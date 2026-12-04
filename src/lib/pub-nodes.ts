import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { Node, mergeAttributes } from "@tiptap/core";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import { detectProvider, isFrameableEmbedUrl } from "./embed-utils";
import { safeColwidth } from "./safe-css";

/**
 * Server-side Tiptap node definitions for the published page pipeline.
 *
 * These are the single source of truth for how custom blocks serialize to
 * HTML outside the live editor: the published page (/p/[slug]), the preview
 * (/preview/[id]) and the synced-block preview inside the editor all build
 * their extension list via buildPubExtensions() so they cannot drift apart.
 * Styling rides on the --pub-* CSS variables emitted by pub-theme.ts.
 *
 * Inline `style` values may use var(): the published pipeline serializes
 * through src/lib/pub-html.ts, which keeps declarations verbatim (plain
 * @tiptap/html on the server would drop var()-valued background/color/border
 * declarations — see that module for the mechanism). Prefer CSS classes in
 * globals.css for anything shared across blocks (.pub-columns, .pub-table-wrap).
 */

// ─────────────────────────────────────────────────────────────────────────────
// URL sanitisation helpers — block javascript:, data:, vbscript:, etc.
// ─────────────────────────────────────────────────────────────────────────────

/** Returns the URL unchanged if it uses http(s), or "" otherwise. */
export function sanitizeUrl(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  try {
    const u = new URL(raw);
    if (u.protocol === "https:" || u.protocol === "http:") return raw;
    return "";
  } catch {
    return "";
  }
}

/**
 * Coerces a block attribute to plain text. Values returned from renderHTML
 * become DOM text nodes / attribute values, which the serializer escapes
 * itself — escaping here as well double-encodes ("Let's" → "Let&#x27;s" on
 * the buyer's screen), so this deliberately does NOT escape.
 */
export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  return String(value);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tables — preserve editor-resized column widths and wrap for horizontal
// scrolling on small screens (styles for .pub-table-wrap live in globals.css).
// ─────────────────────────────────────────────────────────────────────────────

const PubTable = Table.extend({
  renderHTML(props) {
    const table = this.parent?.(props) ?? ["table", 0];
    return ["div", { class: "pub-table-wrap" }, table];
  },
});

function cellWidthAttrs(
  rawColwidth: unknown,
  HTMLAttributes: Record<string, unknown>
) {
  // Only integers reach the style string (see safeColwidth).
  const colwidth = safeColwidth(rawColwidth);
  if (!colwidth) return HTMLAttributes;
  const width = colwidth.reduce((a, b) => a + b, 0);
  return mergeAttributes(HTMLAttributes, {
    style: `width:${width}px;min-width:${width}px;`,
  });
}

const PubTableCell = TableCell.extend({
  renderHTML({ node, HTMLAttributes }) {
    return ["td", cellWidthAttrs(node.attrs.colwidth, HTMLAttributes), 0];
  },
});

const PubTableHeader = TableHeader.extend({
  renderHTML({ node, HTMLAttributes }) {
    return ["th", cellWidthAttrs(node.attrs.colwidth, HTMLAttributes), 0];
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Embed node
// ─────────────────────────────────────────────────────────────────────────────

export const EmbedNodeServer = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      src: { default: null },
      provider: { default: "generic" },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-type="embed"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    // Same provider normalization the editor applies on display: a pasted
    // YouTube/Loom share link becomes its /embed/ form (share pages refuse to
    // be framed). The AI path stores what the user typed, so normalize here too.
    const info = detectProvider(String(HTMLAttributes.src ?? ""));
    const safeSrc = sanitizeUrl(info.embedUrl);
    // Only hosts CSP frame-src allows get an iframe; anything else becomes a
    // plain link, so a stored embed can't frame an arbitrary (phishing) site.
    if (!safeSrc || !isFrameableEmbedUrl(safeSrc)) {
      const href = sanitizeUrl(String(HTMLAttributes.src ?? ""));
      return href
        ? ["p", { "data-type": "embed-link" }, ["a", { href, target: "_blank", rel: "noopener noreferrer nofollow" }, href]]
        : ["p", { "data-type": "embed-link" }];
    }
    // Video providers keep the 16:9 frame; documents/calendars need height.
    const frame = info.aspectRatio
      ? "width:100%;aspect-ratio:16/9;border:0;display:block;"
      : `width:100%;height:${info.height ?? "500px"};aspect-ratio:auto;border:0;display:block;`;
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "embed",
        class: "embed-wrapper",
      }),
      [
        "iframe",
        {
          src: safeSrc,
          frameborder: "0",
          allowfullscreen: "true",
          allow:
            "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
          style: frame,
        },
      ],
    ];
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// CTA Button node — left-aligned, accent color
// ─────────────────────────────────────────────────────────────────────────────

export function createCTAButtonNode(accentColor: string) {
  return Node.create({
    name: "ctaButton",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        label: { default: "Click Here" },
        url: { default: "#" },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="cta-button"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const safeUrl = sanitizeUrl(HTMLAttributes.url) || "#";
      const safeLabel = asText(HTMLAttributes.label) || "Click Here";
      return [
        "div",
        { "data-type": "cta-button", style: "margin:0;" },
        [
          "a",
          {
            href: safeUrl,
            target: "_blank",
            rel: "noopener noreferrer",
            style: `display:inline-block;padding:13px 28px;background:var(--pub-accent, ${accentColor});color:var(--pub-accent-ink, #ffffff);border-radius:var(--pub-radius-sm, 9px);font-weight:700;text-decoration:none;font-size:15px;letter-spacing:-0.01em;`,
          },
          safeLabel,
        ],
      ];
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Logo Grid node — pill-style cards with grayscale-to-color on hover
// ─────────────────────────────────────────────────────────────────────────────

export function createLogoGridNode(isDark: boolean) {
  return Node.create({
    name: "logoGrid",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        logos: {
          default: [],
          parseHTML: (element: HTMLElement) => {
            const data = element.getAttribute("data-logos");
            return data ? JSON.parse(data) : [];
          },
          renderHTML: (attributes: Record<string, unknown>) => ({
            "data-logos": JSON.stringify(attributes.logos),
          }),
        },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="logo-grid"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const logos =
        typeof HTMLAttributes["data-logos"] === "string"
          ? JSON.parse(HTMLAttributes["data-logos"])
          : HTMLAttributes.logos || [];

      const pillBg = isDark ? "#13131a" : "#f1f5f9";
      const children = logos.map(
        (logo: { src: string; alt?: string }) => {
          const safeSrc = sanitizeUrl(logo.src);
          if (!safeSrc) return ["div", {}]; // skip logos with unsafe URLs
          return [
            "div",
            {
              style: `display:inline-flex;align-items:center;padding:10px 20px;background:${pillBg};border-radius:100px;`,
            },
            [
              "img",
              {
                src: safeSrc,
                alt: asText(logo.alt || ""),
                style:
                  "height:28px;object-fit:contain;filter:grayscale(1) opacity(0.55);transition:filter 0.22s ease,transform 0.22s ease;",
              },
            ],
          ];
        }
      );

      return [
        "div",
        mergeAttributes(
          {
            "data-type": "logo-grid",
            style: "display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:2rem 0;",
          },
          { "data-logos": JSON.stringify(logos) }
        ),
        ...children,
      ];
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Form Block node — dark-aware field styles
// ─────────────────────────────────────────────────────────────────────────────

export function createFormBlockNode(isDark: boolean, accentColor: string) {
  return Node.create({
    name: "formBlock",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        formId: {
          default: "",
          parseHTML: (el: HTMLElement) => el.getAttribute("data-form-id") || "",
          renderHTML: (attrs: Record<string, unknown>) => ({ "data-form-id": attrs.formId }),
        },
        fields: {
          default: [],
          parseHTML: (el: HTMLElement) => {
            const d = el.getAttribute("data-fields");
            return d ? JSON.parse(d) : [];
          },
          renderHTML: (attrs: Record<string, unknown>) => ({
            "data-fields": JSON.stringify(attrs.fields),
          }),
        },
        submitLabel: {
          default: "Submit",
          parseHTML: (el: HTMLElement) => el.getAttribute("data-submit-label") || "Submit",
          renderHTML: (attrs: Record<string, unknown>) => ({
            "data-submit-label": attrs.submitLabel,
          }),
        },
        successMessage: {
          default: "Thank you!",
          parseHTML: (el: HTMLElement) =>
            el.getAttribute("data-success-message") || "Thank you!",
          renderHTML: (attrs: Record<string, unknown>) => ({
            "data-success-message": attrs.successMessage,
          }),
        },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="form-block"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const fields =
        typeof HTMLAttributes["data-fields"] === "string"
          ? JSON.parse(HTMLAttributes["data-fields"])
          : HTMLAttributes.fields || [];

      const inputStyle = `width:100%;padding:10px 14px;border:1px solid var(--pub-divider, rgba(0,0,0,0.1));border-radius:var(--pub-radius-sm, 8px);font-size:15px;background:${isDark ? "rgba(255,255,255,0.06)" : "#ffffff"};color:var(--pub-heading-color, #0f172a);font-family:inherit;box-sizing:border-box;`;

      const labelStyle = `display:block;font-size:13px;font-weight:600;margin-bottom:6px;color:var(--pub-heading-color, #0f172a);letter-spacing:0.01em;`;

      const fieldElements = fields.map(
        (field: { id: string; type: string; label: string; required?: boolean }) => [
          "div",
          { style: "margin-bottom:18px;" },
          ["label", { style: labelStyle }, `${field.label}${field.required ? " *" : ""}`],
          field.type === "textarea"
            ? [
                "textarea",
                {
                  name: field.id,
                  placeholder: field.label,
                  "aria-label": field.label,
                  required: field.required || undefined,
                  style: `${inputStyle}min-height:88px;resize:vertical;`,
                },
              ]
            : [
                "input",
                {
                  type: field.type === "phone" ? "tel" : field.type,
                  name: field.id,
                  placeholder: field.label,
                  "aria-label": field.label,
                  required: field.required || undefined,
                  style: inputStyle,
                },
              ],
        ]
      );

      const btnStyle = `margin-top:8px;padding:12px 28px;background:var(--pub-accent, ${accentColor});color:var(--pub-accent-ink, #ffffff);border:none;border-radius:var(--pub-radius-sm, 9px);font-weight:700;font-size:15px;cursor:pointer;letter-spacing:-0.01em;transition:filter 0.2s ease,transform 0.18s ease;`;

      return [
        "div",
        mergeAttributes(
          { "data-type": "form-block", style: "padding:2rem 0;" },
          {
            "data-form-id": HTMLAttributes["data-form-id"] || HTMLAttributes.formId || "",
            "data-fields":
              typeof HTMLAttributes["data-fields"] === "string"
                ? HTMLAttributes["data-fields"]
                : JSON.stringify(fields),
            "data-submit-label":
              HTMLAttributes["data-submit-label"] || HTMLAttributes.submitLabel || "Submit",
            "data-success-message":
              HTMLAttributes["data-success-message"] ||
              HTMLAttributes.successMessage ||
              "Thank you!",
          }
        ),
        [
          "form",
          { style: "max-width:460px;" },
          ...fieldElements,
          [
            "button",
            { type: "submit", style: btnStyle },
            HTMLAttributes["data-submit-label"] || HTMLAttributes.submitLabel || "Submit",
          ],
        ],
      ];
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Contact Card node — dark-aware card backgrounds
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Derives an on-brand avatar gradient from the page accent color. The hue is
 * always the accent itself; only the lightness/opacity of the two stops varies
 * subtly by name so distinct contacts read as a cohesive set rather than the
 * old off-brand rainbow. accentColor may be a raw hex or a CSS var() —
 * color-mix() accepts both, so the editor node views can pass the live
 * --page-accent variable and stay in sync with the published gradients.
 */
export function cardGradient(
  name: string,
  accentColor: string
): readonly [string, string] {
  const variant = (name.charCodeAt(0) || 0) % 4;
  const topMix = 100 - variant * 8; // 100 / 92 / 84 / 76
  const bottomMix = 78 - variant * 6; // 78 / 72 / 66 / 60
  return [
    `color-mix(in srgb, ${accentColor} ${topMix}%, #ffffff)`,
    `color-mix(in srgb, ${accentColor} ${bottomMix}%, #000000)`,
  ];
}

export function cardInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

interface ContactPersonServer {
  id: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  photo: string;
}

export function createContactCardNode(isDark: boolean, accentColor: string) {
  return Node.create({
    name: "contactCard",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        contacts: {
          default: [],
          parseHTML: (element: HTMLElement) => {
            const data = element.getAttribute("data-contacts");
            return data ? JSON.parse(data) : [];
          },
          renderHTML: (attributes: Record<string, unknown>) => ({
            "data-contacts": JSON.stringify(attributes.contacts),
          }),
        },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="contact-card"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const contacts: ContactPersonServer[] =
        typeof HTMLAttributes["data-contacts"] === "string"
          ? JSON.parse(HTMLAttributes["data-contacts"])
          : HTMLAttributes.contacts || [];

      const colStyle =
        contacts.length === 1
          ? "display:grid;grid-template-columns:1fr;gap:16px;padding:1.5rem 0;"
          : "display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;padding:1.5rem 0;";

      const cardBg = isDark ? "var(--pub-card-bg, rgba(255,255,255,0.045))" : "rgba(255,255,255,0.9)";
      const cardBorder = "1px solid var(--pub-divider, rgba(0,0,0,0.075))";
      const namColor = "var(--pub-heading-color, #0f172a)";
      const titleColor = "var(--pub-muted-color, #64748b)";
      const shadow = "var(--pub-shadow-sm, 0 1px 8px rgba(0,0,0,0.07))";

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cardEls: any[] = contacts.map((contact) => {
        const [c1, c2] = cardGradient(contact.name || "A", accentColor);
        const initials = cardInitials(contact.name || "?");

        const safePhoto = sanitizeUrl(contact.photo);
        const safeName = asText(contact.name || "");
        const safeTitle = asText(contact.title || "");
        const safeEmail = asText(contact.email || "");
        const safePhone = asText(contact.phone || "");

        const avatarEl = safePhoto
          ? [
              "img",
              {
                src: safePhoto,
                alt: safeName,
                style:
                  "width:52px;height:52px;border-radius:50%;object-fit:cover;flex-shrink:0;",
              },
            ]
          : [
              "div",
              {
                style: `width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,${c1},${c2});display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:16px;flex-shrink:0;letter-spacing:-0.5px;`,
              },
              initials,
            ];

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const linkEls: any[] = [];
        if (contact.email) {
          // Only allow simple email characters to prevent injection
          const emailDigits = contact.email.replace(/[^\w.@+\-]/g, "");
          linkEls.push([
            "a",
            {
              href: `mailto:${emailDigits}`,
              style: `display:flex;align-items:center;gap:6px;font-size:13px;color:var(--pub-accent-safe, ${accentColor});text-decoration:none;margin-top:5px;`,
            },
            `✉  ${safeEmail}`,
          ]);
        }
        if (contact.phone) {
          linkEls.push([
            "a",
            {
              href: `tel:${contact.phone.replace(/\D/g, "")}`,
              style: `display:flex;align-items:center;gap:6px;font-size:13px;color:var(--pub-accent-safe, ${accentColor});text-decoration:none;margin-top:5px;`,
            },
            `☎  ${safePhone}`,
          ]);
        }

        return [
          "div",
          {
            style: `display:flex;align-items:flex-start;gap:16px;padding:20px;background:${cardBg};border:${cardBorder};border-radius:var(--pub-radius-md, 16px);box-shadow:${shadow};transition:transform 0.2s ease,box-shadow 0.2s ease;`,
          },
          avatarEl,
          [
            "div",
            { style: "flex:1;min-width:0;" },
            [
              "p",
              { style: `margin:0 0 3px;font-weight:700;font-size:15px;line-height:1.3;color:${namColor};` },
              safeName,
            ],
            [
              "p",
              { style: `margin:0 0 10px;font-size:11.5px;font-weight:600;color:${titleColor};text-transform:uppercase;letter-spacing:0.06em;` },
              safeTitle,
            ],
            ...linkEls,
          ],
        ];
      });

      return [
        "div",
        mergeAttributes(
          { "data-type": "contact-card", style: colStyle },
          { "data-contacts": JSON.stringify(contacts) }
        ),
        ...cardEls,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ] as any;
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Banner node — announcement / highlight bar
// ─────────────────────────────────────────────────────────────────────────────

export function createBannerNode(accentColor: string) {
  return Node.create({
    name: "banner",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        text:      { default: "Add your announcement here" },
        emoji:     { default: "📢" },
        bgStyle:   { default: "accent" },
        link:      { default: "" },
        linkLabel: { default: "Learn more →" },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="banner"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const bgStyle = HTMLAttributes["data-bg-style"] || HTMLAttributes.bgStyle || "accent";
      const text     = asText(HTMLAttributes["data-text"]      || HTMLAttributes.text      || "");
      const emoji    = asText(HTMLAttributes["data-emoji"]     || HTMLAttributes.emoji     || "");
      const link     = sanitizeUrl(HTMLAttributes["data-link"]     || HTMLAttributes.link      || "");
      const linkLabel = asText(HTMLAttributes["data-link-label"] || HTMLAttributes.linkLabel || "Learn more →");

      const bgCss =
        bgStyle === "warning"
          ? "background:#fef3c7;color:#92400e;"
          : bgStyle === "subtle"
          ? `background:color-mix(in srgb, ${accentColor} 10%, transparent);color:var(--pub-accent-safe, ${accentColor});`
          : `background:var(--pub-accent, ${accentColor});color:var(--pub-accent-ink, #ffffff);`;

      const innerContent = link
        ? [
            "a",
            {
              href: link,
              target: "_blank",
              rel: "noopener noreferrer",
              style: "display:flex;align-items:center;justify-content:space-between;gap:16px;text-decoration:none;color:inherit;",
            },
            ["span", { style: "font-size:14px;font-weight:600;" }, emoji ? `${emoji} ${text}` : text],
            ["span", { style: "font-size:13px;font-weight:700;white-space:nowrap;text-decoration:underline;text-underline-offset:3px;" }, linkLabel],
          ]
        : [
            "div",
            { style: "display:flex;align-items:center;" },
            ["span", { style: "font-size:14px;font-weight:600;" }, emoji ? `${emoji} ${text}` : text],
          ];

      return [
        "div",
        mergeAttributes(
          {
            "data-type":       "banner",
            "data-bg-style":   bgStyle,
            "data-text":       HTMLAttributes["data-text"]        || HTMLAttributes.text       || "",
            "data-emoji":      HTMLAttributes["data-emoji"]       || HTMLAttributes.emoji      || "",
            "data-link":       HTMLAttributes["data-link"]        || HTMLAttributes.link       || "",
            "data-link-label": HTMLAttributes["data-link-label"]  || HTMLAttributes.linkLabel  || "Learn more →",
          },
          { style: `${bgCss}border-radius:var(--pub-radius-md, 12px);padding:14px 20px;margin:8px 0;` }
        ),
        innerContent,
      ];
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Testimonial node — styled quote card with accent border
// ─────────────────────────────────────────────────────────────────────────────

export function createTestimonialNode(isDark: boolean, accentColor: string) {
  return Node.create({
    name: "testimonial",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        quote:  { default: "" },
        author: { default: "" },
        role:   { default: "" },
        avatar: { default: "" },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="testimonial"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const safeQuote  = asText(HTMLAttributes["data-quote"]  || HTMLAttributes.quote  || "");
      const safeAuthor = asText(HTMLAttributes["data-author"] || HTMLAttributes.author || "");
      const safeRole   = asText(HTMLAttributes["data-role"]   || HTMLAttributes.role   || "");
      const safeAvatar = sanitizeUrl(HTMLAttributes["data-avatar"] || HTMLAttributes.avatar || "");

      const cardBg = isDark ? "var(--pub-card-bg, rgba(255,255,255,0.04))" : "#ffffff";
      const cardBorder = "var(--pub-divider, rgba(0,0,0,0.06))";
      const textColor = "var(--pub-heading-color, #1e293b)";
      const mutedColor = "var(--pub-muted-color, #64748b)";

      const initials = safeAuthor
        .split(" ")
        .map((n: string) => n[0] || "")
        .slice(0, 2)
        .join("")
        .toUpperCase() || "?";

      const avatarEl = safeAvatar
        ? [
            "img",
            {
              src: safeAvatar,
              alt: safeAuthor,
              style: "width:40px;height:40px;border-radius:50%;object-fit:cover;flex-shrink:0;",
            },
          ]
        : [
            "div",
            {
              style: `width:40px;height:40px;border-radius:50%;background:var(--pub-accent, ${accentColor});display:flex;align-items:center;justify-content:center;color:var(--pub-accent-ink, #fff);font-weight:700;font-size:14px;flex-shrink:0;`,
            },
            initials,
          ];

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const children: any[] = [
        ["div", { style: "font-size:32px;line-height:1;opacity:0.15;margin-bottom:12px;" }, "“"],
        ["p", { style: `font-size:16px;line-height:1.7;color:${textColor};margin:0 0 16px;font-style:italic;` }, `“${safeQuote}”`],
      ];

      if (safeAuthor) {
        children.push([
          "div",
          { style: "display:flex;align-items:center;gap:12px;" },
          avatarEl,
          [
            "div",
            {},
            ["p", { style: `margin:0;font-weight:700;font-size:14px;color:${textColor};` }, safeAuthor],
            ...(safeRole ? [["p", { style: `margin:2px 0 0;font-size:12px;color:${mutedColor};` }, safeRole]] : []),
          ],
        ]);
      }

      return [
        "div",
        mergeAttributes(
          {
            "data-type":   "testimonial",
            "data-quote":  HTMLAttributes["data-quote"]  || HTMLAttributes.quote  || "",
            "data-author": HTMLAttributes["data-author"] || HTMLAttributes.author || "",
            "data-role":   HTMLAttributes["data-role"]   || HTMLAttributes.role   || "",
            "data-avatar": HTMLAttributes["data-avatar"] || HTMLAttributes.avatar || "",
          },
          {
            style: `background:${cardBg};border:1px solid ${cardBorder};border-left:4px solid var(--pub-accent, ${accentColor});border-radius:var(--pub-radius-md, 12px);padding:24px;margin:12px 0;box-shadow:var(--pub-shadow-sm, 0 0 0 0 rgba(0,0,0,0));`,
          }
        ),
        ...children,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ] as any;
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Metrics node — row of stat cards
// ─────────────────────────────────────────────────────────────────────────────

export function createMetricsNode(isDark: boolean, accentColor: string) {
  return Node.create({
    name: "metrics",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        metrics: {
          default: [],
          parseHTML: (element: HTMLElement) => {
            const data = element.getAttribute("data-metrics");
            return data ? JSON.parse(data) : [];
          },
          renderHTML: (attributes: Record<string, unknown>) => ({
            "data-metrics": JSON.stringify(attributes.metrics),
          }),
        },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-type="metrics"]' }];
    },
    renderHTML({ HTMLAttributes }) {
      const metrics =
        typeof HTMLAttributes["data-metrics"] === "string"
          ? JSON.parse(HTMLAttributes["data-metrics"])
          : HTMLAttributes.metrics || [];

      // Single source: emitted by getPubCssVars/getEditorNodeVars (pub-theme.ts)
      const cellBg = "var(--metric-cell-bg, rgba(255,255,255,0.85))";
      const valueColor = `var(--pub-accent-safe, ${accentColor})`;
      const labelColor = "var(--pub-muted-color, #64748b)";

      const cells = metrics.map(
        (m: { value: string; label: string }) => [
          "div",
          { style: `text-align:center;padding:24px 16px;border-radius:var(--pub-radius-md, 10px);background:${cellBg};box-shadow:var(--pub-shadow-sm, 0 0 0 0 rgba(0,0,0,0));` },
          ["div", { style: `font-size:28px;font-weight:800;letter-spacing:-0.02em;color:${valueColor};margin-bottom:6px;` }, asText(m.value)],
          ["div", { style: `font-size:13px;font-weight:500;color:${labelColor};` }, asText(m.label)],
        ]
      );

      return [
        "div",
        mergeAttributes(
          { "data-type": "metrics" },
          {
            "data-metrics": JSON.stringify(metrics),
            style: `display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;padding:14px;margin:12px 0;border-radius:var(--pub-radius-lg, 16px);background:var(--pub-wash, transparent);`,
          }
        ),
        ...cells,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ] as any;
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Spacer node — vertical whitespace
// ─────────────────────────────────────────────────────────────────────────────

const SPACER_HEIGHTS: Record<string, number> = {
  sm: 24,
  md: 48,
  lg: 80,
  xl: 120,
};

export const SpacerNodeServer = Node.create({
  name: "spacer",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      height: { default: "md" },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-type="spacer"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    const h = HTMLAttributes["data-height"] || HTMLAttributes.height || "md";
    const px = SPACER_HEIGHTS[h] ?? 48;
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "spacer",
        "data-height": h,
        style: `height:${px}px;`,
      }),
    ];
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Synced Block fallback — content is normally resolved before generateHTML,
// but this handles any unresolved references gracefully.
// ─────────────────────────────────────────────────────────────────────────────

export const SyncedBlockServerFallback = Node.create({
  name: "syncedBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      syncedBlockId: { default: null },
      blockName: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-type="synced-block"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "synced-block",
        "data-synced-block-id": HTMLAttributes.syncedBlockId || "",
        style:
          "padding:12px 16px;border:1px dashed #cbd5e1;border-radius:8px;color:#94a3b8;font-size:13px;",
      }),
      `[Synced: ${asText(HTMLAttributes.blockName) || "Unknown block"}]`,
    ];
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Columns — side-by-side layout (2–3 columns, stacked on mobile). One
// definition serves the editor AND the published renderer: the nodes are
// plain containers (contentDOM, no React node view), styled entirely by the
// .pub-content CSS in globals.css.
// ─────────────────────────────────────────────────────────────────────────────

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      /** Inserts a columns block with `count` empty columns. */
      insertColumns: (count: 2 | 3) => ReturnType;
    };
  }
}

export const ColumnNode = Node.create({
  name: "column",
  content: "block+",
  isolating: true,
  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "column" }), 0];
  },
});

export const ColumnsNode = Node.create({
  name: "columns",
  group: "block",
  content: "column{2,3}",
  isolating: true,
  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "columns", class: "pub-columns" }),
      0,
    ];
  },
  addCommands() {
    return {
      insertColumns:
        (count) =>
        ({ commands }) => {
          const column = () => ({
            type: "column",
            content: [{ type: "paragraph" }],
          });
          return commands.insertContent({
            type: this.name,
            content: Array.from({ length: count }, column),
          });
        },
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Extension list + sanitizer config shared by every published-output surface
// ─────────────────────────────────────────────────────────────────────────────

export interface PubExtensionOptions {
  isDark?: boolean;
  accentColor?: string;
}

export function buildPubExtensions({
  isDark = false,
  accentColor = "#64748b",
}: PubExtensionOptions = {}) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow" },
      },
    }),
    Image,
    PubTable,
    TableRow,
    PubTableCell,
    PubTableHeader,
    TextStyle,
    Color,
    EmbedNodeServer,
    createCTAButtonNode(accentColor),
    createLogoGridNode(isDark),
    createFormBlockNode(isDark, accentColor),
    createContactCardNode(isDark, accentColor),
    createBannerNode(accentColor),
    createTestimonialNode(isDark, accentColor),
    createMetricsNode(isDark, accentColor),
    SpacerNodeServer,
    SyncedBlockServerFallback,
    ColumnsNode,
    ColumnNode,
  ];
}

/** DOMPurify options for HTML produced by buildPubExtensions(). */
export const PUB_SANITIZE_CONFIG: {
  ADD_TAGS: string[];
  ADD_ATTR: string[];
  ALLOWED_URI_REGEXP: RegExp;
} = {
  ADD_TAGS: ["iframe"],
  ADD_ATTR: [
    "allow",
    "allowfullscreen",
    "frameborder",
    "target",
    "data-type",
    "data-logos",
    "data-contacts",
    "data-form-id",
    "data-fields",
    "data-submit-label",
    "data-success-message",
    "data-text",
    "data-emoji",
    "data-bg-style",
    "data-link",
    "data-link-label",
    "data-synced-block-id",
    "data-block-name",
    "data-quote",
    "data-author",
    "data-role",
    "data-avatar",
    "data-metrics",
    "data-height",
    "data-colwidth",
  ],
  ALLOWED_URI_REGEXP:
    /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
};
