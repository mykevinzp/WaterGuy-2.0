// send-push: sends unsent alerts (public.notifications rows) as Firebase Cloud Messaging web pushes.
// Called every minute by pg_cron (migration 0011). Requests must carry the x-cron-secret header.
// Deploy with --no-verify-jwt; the shared secret is the check instead.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("PUSH_CRON_SECRET")!;
const SA = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT")!) as {
  project_id: string;
  client_email: string;
  private_key: string;
};

const enc = new TextEncoder();

function b64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === "string" ? enc.encode(data) : new Uint8Array(data);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

// Google OAuth token for the Firebase service account (JWT bearer flow).
async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: SA.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const pem = SA.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${header}.${claims}`));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${b64url(sig)}`,
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`oauth: ${JSON.stringify(j)}`);
  return j.access_token as string;
}

// PostgREST call as the service role (bypasses RLS).
function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return new Response("forbidden", { status: 403 });
  }

  // Only alerts from the last hour: old ones are never pushed.
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const nr = await rest(
    `notifications?select=id,user_id,title,body&push_sent_at=is.null` +
      `&created_at=gte.${encodeURIComponent(since)}&order=created_at.asc&limit=100`,
  );
  if (!nr.ok) return new Response(`read notifications: ${await nr.text()}`, { status: 500 });
  const items = (await nr.json()) as { id: number | string; user_id: string; title: string; body: string | null }[];
  if (items.length === 0) return new Response("nothing to send", { status: 200 });

  const userIds = [...new Set(items.map((i) => i.user_id))];
  const tr = await rest(`push_tokens?select=token,user_id&user_id=in.(${userIds.join(",")})`);
  if (!tr.ok) return new Response(`read tokens: ${await tr.text()}`, { status: 500 });
  const tokens = (await tr.json()) as { token: string; user_id: string }[];

  const access = await accessToken();
  const fcm = `https://fcm.googleapis.com/v1/projects/${SA.project_id}/messages:send`;
  const dead: string[] = [];
  let sent = 0;

  for (const n of items) {
    for (const t of tokens.filter((x) => x.user_id === n.user_id)) {
      const r = await fetch(fcm, {
        method: "POST",
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: { token: t.token, notification: { title: n.title, body: n.body ?? "" } },
        }),
      });
      if (r.ok) {
        sent++;
      } else {
        const txt = await r.text();
        // Device no longer subscribed, or token invalid: forget it.
        if (txt.includes("UNREGISTERED") || txt.includes("INVALID_ARGUMENT")) dead.push(t.token);
        console.error("fcm", r.status, txt);
      }
    }
  }

  if (dead.length) {
    await rest(`push_tokens?token=in.(${dead.map((d) => encodeURIComponent(`"${d}"`)).join(",")})`, {
      method: "DELETE",
    });
  }

  // Mark every item handled, even with no tokens, so nothing is retried forever.
  await rest(`notifications?id=in.(${items.map((i) => i.id).join(",")})`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ push_sent_at: new Date().toISOString() }),
  });

  return new Response(JSON.stringify({ notifications: items.length, sent, removed: dead.length }), {
    headers: { "Content-Type": "application/json" },
  });
});
