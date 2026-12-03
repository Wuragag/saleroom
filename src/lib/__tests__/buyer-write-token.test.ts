import { describe, expect, it } from "vitest";
import { signBuyerWriteToken, signWriteToken, verifyBuyerWriteToken, verifyWriteToken } from "../buyer-write-token";

const SECRET = "test-secret";

describe("buyer write token", () => {
  it("verifies a token for the session it was issued for", () => {
    const token = signBuyerWriteToken("sess_1", SECRET);
    expect(verifyBuyerWriteToken("sess_1", token, SECRET)).toBe(true);
  });

  it("rejects the token for another session", () => {
    const token = signBuyerWriteToken("sess_1", SECRET);
    expect(verifyBuyerWriteToken("sess_2", token, SECRET)).toBe(false);
  });

  it("rejects a token signed with another secret", () => {
    const token = signBuyerWriteToken("sess_1", "other-secret");
    expect(verifyBuyerWriteToken("sess_1", token, SECRET)).toBe(false);
  });

  it("rejects missing and malformed tokens", () => {
    expect(verifyBuyerWriteToken("sess_1", null, SECRET)).toBe(false);
    expect(verifyBuyerWriteToken("sess_1", "", SECRET)).toBe(false);
    expect(verifyBuyerWriteToken("sess_1", "zz", SECRET)).toBe(false);
    const token = signBuyerWriteToken("sess_1", SECRET);
    expect(verifyBuyerWriteToken("sess_1", token.slice(0, 62), SECRET)).toBe(false);
    expect(verifyBuyerWriteToken("sess_1", token.toUpperCase(), SECRET)).toBe(false);
  });

  it("binds the scope: a session token can't write to a page view with the same id", () => {
    const token = signBuyerWriteToken("id_1", SECRET);
    expect(verifyWriteToken("page-view", "id_1", token, SECRET)).toBe(false);
    expect(verifyWriteToken("page-view", "id_1", signWriteToken("page-view", "id_1", SECRET), SECRET)).toBe(true);
  });
});
