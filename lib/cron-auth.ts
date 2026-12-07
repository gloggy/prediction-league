import { timingSafeEqual } from "crypto";

// Constant-time check of a request's `Authorization: Bearer <token>` against
// CRON_SECRET. Shared by the scheduler + the agent-resolution endpoints.
// Fails closed: if the secret is unset or the token doesn't match, returns false.
// Bearer-only (no query-param fallback) so the secret never leaks into logs.
export function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = request.headers.get("authorization") ?? "";
  const provided = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
