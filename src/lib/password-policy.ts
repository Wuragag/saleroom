/**
 * Password rules for sign-up, reset and change (SOC 2 CC6.1, ISO 27001
 * A.5.17). Follows NIST SP 800-63B: a length floor and a blocklist of
 * known-bad choices instead of composition rules, no forced rotation.
 * Brute force is handled separately (sign-in failure limits in auth.ts).
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

/** The most common choices in breach corpora (lowercased), plus product terms. */
const COMMON = new Set([
  "password", "password1", "password12", "password123", "password1234", "passw0rd",
  "123456789", "1234567890", "12345678910", "0123456789", "987654321", "1111111111",
  "0000000000", "1234512345", "1q2w3e4r5t", "qwertyuiop", "qwerty1234", "qwerty12345",
  "asdfghjkl", "zxcvbnm123", "iloveyou12", "letmein123", "welcome123", "welcome1234",
  "admin12345", "administrator", "abc1234567", "abcdefghij", "football12", "baseball12",
  "monkey1234", "dragon1234", "sunshine12", "princess12", "trustno1234", "changeme12",
  "changeme123", "secret1234", "superman12", "starwars12", "computer12", "whatever12",
  "qazwsxedc1", "1qaz2wsx3edc", "aa12345678", "a123456789", "q1w2e3r4t5", "p@ssw0rd123",
  "dealbeam123", "dealbeam1234", "salesroom1", "saleroom123",
]);

export type PasswordProblem = "too_short" | "too_long" | "common" | "contains_email";

export function checkPassword(password: string, email?: string | null): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "too_short";
  if (password.length > PASSWORD_MAX_LENGTH) return "too_long";
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(lower)) return "common";
  const local = email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) return "contains_email";
  return null;
}

export function passwordProblemMessage(problem: PasswordProblem): string {
  switch (problem) {
    case "too_short":
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
    case "too_long":
      return `Password must be at most ${PASSWORD_MAX_LENGTH} characters`;
    case "common":
      return "That password is too common. Choose something harder to guess.";
    case "contains_email":
      return "Password can't contain your email address";
  }
}
