import { describe, it, expect } from "vitest";
import { escapeEmailHtml, viewNotificationWho } from "@/lib/email";

describe("escapeEmailHtml", () => {
  it("escapes markup and both quote styles", () => {
    expect(escapeEmailHtml(`<img src=x onerror="a('b')">&`)).toBe(
      "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;"
    );
  });

  it("escapes & first so entities aren't double-decoded", () => {
    expect(escapeEmailHtml("&lt;")).toBe("&amp;lt;");
  });

  it("leaves plain text alone", () => {
    expect(escapeEmailHtml("Q3 Proposal — Acme")).toBe("Q3 Proposal — Acme");
  });
});

describe("viewNotificationWho", () => {
  it("prefers the contact name, then email, then 'Someone'", () => {
    expect(viewNotificationWho({ visitorName: "Maya Chen", visitorEmail: "maya@acme.com" })).toBe(
      "Maya Chen"
    );
    expect(viewNotificationWho({ visitorName: "  ", visitorEmail: "maya@acme.com" })).toBe(
      "maya@acme.com"
    );
    expect(viewNotificationWho({ visitorName: null, visitorEmail: null })).toBe("Someone");
  });
});
