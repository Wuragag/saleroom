/**
 * Session lifetime policy (access control: SOC 2 CC6.1, ISO 27001 A.8.5).
 *
 * - Idle timeout: the session JWT expires SESSION_IDLE_TIMEOUT_S after the
 *   last request that refreshed it (Auth.js re-issues the cookie on use, at
 *   most every SESSION_UPDATE_AGE_S), so an abandoned browser signs out.
 * - Absolute lifetime: however active, a session older than
 *   SESSION_ABSOLUTE_MAX_MS since sign-in ends and the user signs in again
 *   (password, and the second factor when enrolled).
 */
export const SESSION_IDLE_TIMEOUT_S = 12 * 60 * 60;
export const SESSION_UPDATE_AGE_S = 15 * 60;
export const SESSION_ABSOLUTE_MAX_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * True once a session signed in at `authTime` has outlived the absolute
 * lifetime. A token without authTime (issued before this policy) gets one
 * stamped the next time it is refreshed (auth.ts), so it isn't cut off
 * mid-session at deploy.
 */
export function sessionPastAbsoluteLifetime(authTime: unknown, now: number): boolean {
  return typeof authTime === "number" && now - authTime > SESSION_ABSOLUTE_MAX_MS;
}
