import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Route gate, run before a page is sent. The database still enforces every rule;
// this stops signed-out visitors and wrong-role accounts from receiving the wrong screen.
const ROLE_HOME: Record<string, string> = {
  customer: "/customer",
  supplier: "/supplier",
  admin: "/admin",
};

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // Carries any refreshed session cookies over to the redirect response.
  const redirectTo = (path: string) => {
    const r = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  const section = "/" + (request.nextUrl.pathname.split("/")[1] ?? "");
  const isAdmin = section === "/admin";

  const { data: { user } } = await supabase.auth.getUser();

  // The admin page shows its own login form when signed out.
  if (!user) return isAdmin ? response : redirectTo("/sign-in");

  const { data: profile, error } = await supabase.rpc("my_profile");
  if (error) return response; // let the page show the error

  const role = (profile as { role?: string } | null)?.role;
  if (!role) return isAdmin ? response : redirectTo("/sign-up");

  const home = ROLE_HOME[role];
  if (!home) return redirectTo("/sign-in");
  if (home !== section) return redirectTo(home);

  return response;
}

export const config = {
  matcher: ["/customer/:path*", "/supplier/:path*", "/admin/:path*"],
};
