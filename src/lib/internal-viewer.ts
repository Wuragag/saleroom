import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

/**
 * Is the signed-in requester on the seller side of this page — its creator
 * or a member of its team? Their visits to the live /p link are QA, not buyer
 * engagement: they must not create visitors, sessions or page views, fire
 * "new visitor" emails at themselves, or (via a CTA click) mark the room
 * High Intent forever.
 *
 * Only covers a seller who is signed in in that browser; a logged-out seller
 * (phone, incognito) is indistinguishable from a buyer. Anonymous requests
 * cost nothing (the JWT decode finds no session); a signed-in one costs one
 * indexed TeamMember lookup.
 */
export async function isInternalViewer(page: {
  userId: string;
  teamId: string | null;
}): Promise<boolean> {
  let userId: string | undefined;
  try {
    userId = (await auth())?.user?.id;
  } catch {
    return false; // never let an auth hiccup break public tracking
  }
  if (!userId) return false;
  if (userId === page.userId) return true;
  if (!page.teamId) return false;
  const member = await prisma.teamMember.findUnique({
    where: { userId_teamId: { userId, teamId: page.teamId } },
    select: { userId: true },
  });
  return member !== null;
}
