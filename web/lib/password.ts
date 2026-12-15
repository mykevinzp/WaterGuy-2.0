// Mirrors the database rules in migration 0008 (_password_ok, _passphrase_ok).
// Returns the first problem, or null when the value is acceptable.
export function passwordProblem(p: string): string | null {
  if (p.length < 10) return "Password must be at least 10 characters.";
  if (!/[A-Z]/.test(p)) return "Add an upper-case letter.";
  if (!/[a-z]/.test(p)) return "Add a lower-case letter.";
  if (!/[0-9]/.test(p)) return "Add a number.";
  if (!/[^A-Za-z0-9]/.test(p)) return "Add a symbol (for example ! or #).";
  return null;
}

// A recovery passphrase: at least 4 words and 20 characters.
export function passphraseProblem(p: string): string | null {
  const t = p.trim();
  if (t.length < 20 || t.split(/\s+/).length < 4) return "Use at least 4 words and 20 characters for the recovery passphrase.";
  return null;
}
