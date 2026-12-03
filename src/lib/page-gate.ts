import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";

/**
 * Buyer-page access gates (password + email), shared by every surface that
 * serves a published page's content: the page itself, its password screen,
 * and the Mutual Action Plan endpoints. One implementation so a new surface
 * can't forget a gate.
 */

/** How long a correct page password is remembered (cookie + signed expiry). */
export const PAGE_AUTH_TTL_MS = 24 * 60 * 60 * 1000;

export const pageAuthCookieName = (pageId: string) => `page_auth_${pageId}`;
export const refCookieName = (pageId: string) => `db_ref_${pageId}`;
/**
 * Email gate passed by an address that already had a contact on this page.
 * Signed, not a contact token: handing out the existing contact's refToken
 * let anyone who knew a recipient's email become that recipient in the
 * seller's analytics (and read their personal tracking token).
 */
export const gatePassCookieName = (pageId: string) => `db_gate_${pageId}`;
export const GATE_PASS_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Pre-rebrand ref cookie name, still honoured so in-flight refs survive. */
export const legacyRefCookieName = (pageId: string) => `sr_ref_${pageId}`;

export function pageAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be set");
  return secret;
}

function mac(secret: string, pageId: string, passwordHash: string, exp: number): string {
  // The bcrypt hash is part of the MAC, so changing the page password
  // invalidates every outstanding cookie; a DB leak alone can't forge one.
  return createHmac("sha256", secret)
    .update(`${pageId}:${passwordHash}:${exp}`)
    .digest("hex");
}

/** `<expiryMs>.<hmac>` check shared by the page-auth and gate-pass cookies. */
function verifyExpiringToken(
  token: string | undefined | null,
  now: number,
  macFor: (exp: number) => string
): boolean {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const expStr = token.slice(0, dot);
  if (!/^\d{1,16}$/.test(expStr)) return false;
  const exp = Number(expStr);
  if (exp <= now) return false;
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(macFor(exp));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function gatePassMac(secret: string, pageId: string, exp: number): string {
  return createHmac("sha256", secret).update(`email-gate:v1:${pageId}:${exp}`).digest("hex");
}

/** Token for the `db_gate_<id>` cookie: `<expiryMs>.<hmac>`. */
export function signGatePass(pageId: string, secret: string, now: number = Date.now()): string {
  const exp = now + GATE_PASS_TTL_MS;
  return `${exp}.${gatePassMac(secret, pageId, exp)}`;
}

export function verifyGatePass(
  token: string | undefined | null,
  pageId: string,
  secret: string,
  now: number = Date.now()
): boolean {
  return verifyExpiringToken(token, now, (exp) => gatePassMac(secret, pageId, exp));
}

/** Token for the `page_auth_<id>` cookie: `<expiryMs>.<hmac>`. */
export function signPageAuthToken(
  pageId: string,
  passwordHash: string,
  secret: string,
  now: number = Date.now()
): string {
  const exp = now + PAGE_AUTH_TTL_MS;
  return `${exp}.${mac(secret, pageId, passwordHash, exp)}`;
}

/** Constant-time check of a `page_auth_<id>` cookie, including its expiry. */
export function verifyPageAuthToken(
  token: string | undefined | null,
  pageId: string,
  passwordHash: string,
  secret: string,
  now: number = Date.now()
): boolean {
  return verifyExpiringToken(token, now, (exp) => mac(secret, pageId, passwordHash, exp));
}

interface CookieReader {
  get(name: string): { value: string } | undefined;
}

/**
 * The ref token from the page's ref cookie, if it is a real PageContact token
 * for THIS page — merely having a cookie of the right name is not enough.
 */
export async function validRefToken(
  pageId: string,
  cookies: CookieReader
): Promise<string | null> {
  const candidates = [
    cookies.get(refCookieName(pageId))?.value,
    cookies.get(legacyRefCookieName(pageId))?.value,
  ].filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 64);
  for (const refToken of candidates) {
    const contact = await prisma.pageContact.findUnique({
      where: { refToken },
      select: { pageId: true },
    });
    if (contact?.pageId === pageId) return refToken;
  }
  return null;
}

export interface GatedPage {
  id: string;
  password: string | null;
  requireEmail: boolean;
}

export interface BuyerGateState {
  /** Email gate passed (or not required). */
  emailOk: boolean;
  /** Password gate passed (or not required). */
  passwordOk: boolean;
  /** Validated ref token for attribution, when one is present. */
  refToken: string | null;
}

export async function buyerGateState(
  page: GatedPage,
  cookies: CookieReader
): Promise<BuyerGateState> {
  const refToken = await validRefToken(page.id, cookies);
  const passwordOk =
    !page.password ||
    verifyPageAuthToken(
      cookies.get(pageAuthCookieName(page.id))?.value,
      page.id,
      page.password,
      pageAuthSecret()
    );
  const emailOk =
    !page.requireEmail ||
    refToken !== null ||
    verifyGatePass(cookies.get(gatePassCookieName(page.id))?.value, page.id, pageAuthSecret());
  return { emailOk, passwordOk, refToken };
}

/** True when the visitor has passed every gate the page has. */
export async function passesBuyerGates(
  page: GatedPage,
  cookies: CookieReader
): Promise<boolean> {
  const s = await buyerGateState(page, cookies);
  return s.emailOk && s.passwordOk;
}
