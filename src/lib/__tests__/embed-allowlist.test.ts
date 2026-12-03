import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { FRAMEABLE_HOSTS, isFrameableEmbedUrl } from "../embed-utils";
import { renderPubHtml } from "../pub-html";

const embed = (src: string) => ({ type: "doc", content: [{ type: "embed", attrs: { src } }] });

describe("embed allowlist", () => {
  it("matches the CSP frame-src in next.config.mjs", () => {
    const config = readFileSync(path.join(__dirname, "../../../next.config.mjs"), "utf8");
    const directive = config.match(/"frame-src ([^"]+)"/)?.[1] ?? "";
    const hosts = directive.split(/\s+/).map((h) => h.replace(/^https:\/\//, "")).sort();
    expect(hosts).toEqual([...FRAMEABLE_HOSTS].sort());
  });

  it("accepts only https URLs on allowed hosts", () => {
    expect(isFrameableEmbedUrl("https://www.youtube-nocookie.com/embed/abc")).toBe(true);
    expect(isFrameableEmbedUrl("http://www.youtube.com/embed/abc")).toBe(false);
    expect(isFrameableEmbedUrl("https://www.youtube.com.evil.example/embed")).toBe(false);
    expect(isFrameableEmbedUrl("https://evil.example/phish")).toBe(false);
    expect(isFrameableEmbedUrl("javascript:alert(1)")).toBe(false);
  });

  it("frames allowed providers and turns anything else into a plain link", () => {
    const yt = renderPubHtml(embed("https://www.youtube.com/watch?v=dQw4w9WgXcQ") as never).html;
    expect(yt).toContain('<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    const evil = renderPubHtml(embed("https://evil.example/phish") as never).html;
    expect(evil).not.toContain("<iframe");
    expect(evil).toContain('href="https://evil.example/phish"');
    const js = renderPubHtml(embed("javascript:alert(1)") as never).html;
    expect(js).not.toContain("<iframe");
    expect(js).not.toContain("javascript:");
  });
});
