import Image from "next/image";
import { Mail } from "lucide-react";
import { initials } from "@/lib/utils";

/** The seller rep shown in the published page's hero ("Your contact"). */
export interface PubRep {
  name: string;
  email: string;
  avatarUrl?: string | null;
}

/** Page owner (Prisma User fields) → rep card data; null without an email. */
export function toPubRep(
  user: { name?: string | null; lastName?: string | null; email?: string | null; avatarUrl?: string | null } | null | undefined
): PubRep | null {
  const email = user?.email?.trim();
  if (!email) return null;
  const name = [user?.name, user?.lastName].map((s) => s?.trim()).filter(Boolean).join(" ");
  return { name: name || email.split("@")[0], email, avatarUrl: user?.avatarUrl || null };
}

// Avatars uploaded through the app live on Vercel Blob (an allowed
// next/image host); anything else is shown as-is rather than proxied.
const OPTIMIZABLE = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

/**
 * Rep card in the hero band: avatar (photo or initials), name, "Your
 * contact" label and an email action. A raised surface, so it reads the
 * page's own text colours (not the band's). The email button is a tracked
 * CTA (data-cta → buyer-analytics-tracker).
 */
export function PubRepCard({ rep, subject }: { rep: PubRep; subject?: string }) {
  const first = rep.name.split(/\s+/)[0] || rep.name;
  const href = `mailto:${encodeURI(rep.email)}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
  const src = rep.avatarUrl && /^https:\/\//i.test(rep.avatarUrl) ? rep.avatarUrl : null;
  return (
    <aside className="pub-rep" aria-label="Your contact">
      <div className="pub-rep-who">
        <span className="pub-rep-avatar" aria-hidden="true">
          {src ? (
            <Image src={src} alt="" width={48} height={48} unoptimized={!OPTIMIZABLE.test(src)} />
          ) : (
            initials(rep.name)
          )}
        </span>
        <div className="pub-rep-id">
          <p className="pub-rep-label">Your contact</p>
          <p className="pub-rep-name">{rep.name}</p>
          <p className="pub-rep-mail">{rep.email}</p>
        </div>
      </div>
      <a className="pub-btn pub-btn-primary pub-rep-action" href={href} data-cta="">
        <Mail aria-hidden="true" />
        <span>
          Email<span className="pub-rep-first"> {first}</span>
        </span>
      </a>
    </aside>
  );
}
