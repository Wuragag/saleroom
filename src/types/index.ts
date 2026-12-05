export interface PageLink {
  id: string;
  label: string;
  url: string;
}

export interface FormField {
  id: string;
  type: "text" | "email" | "phone" | "textarea";
  label: string;
  required: boolean;
  preset?: boolean;
}

export interface TabData {
  id: string;
  name: string;
  order: number;
  content: string;
  /** Seller's explicit pricing-tab choice; null/undefined = infer from name */
  isPricing?: boolean | null;
  pageId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PageAnalytics {
  views: number;
  avgDuration: number;
  linkClicks: number;
  shares: number;
}

export interface TemplateData {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  tabs: string; // JSON string: Array<{ label: string; content: TiptapJSON }>
  isDefault: boolean;
  usageCount: number;
  createdAt: string;
}

export interface PageData {
  id: string;
  title: string;
  slug: string;
  content: string;
  published: boolean;
  userId: string;
  tabs: TabData[];
  font: string;
  headingFont: string;
  accentColor: string;
  layoutWidth: string;
  background: string;
  tabPlacement: string;
  logoUrl: string;
  coverImage: string;
  coverLayout: string;
  coverHeight: string;
  heroLayout: string;
  showContact?: boolean;
  eyebrow: string;
  subtitle: string;
  themeRadius: string;
  themeDepth: string;
  links: string;
  password?: string | null;
  tags: string;   // JSON-encoded string[]
  createdAt: string;
  updatedAt: string;
  /** Page owner as shown on the published page's rep card (editor parity). */
  rep?: { name: string; email: string; avatarUrl?: string | null } | null;
}

/** Shape used in the dashboard listing */
export interface PageListItem {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  accentColor: string;
  background: string;
  tags: string[];
  updatedAt: string;
  createdAt: string;
  user: { name: string };
  visibility?: "TEAM" | "PRIVATE";
  lockedById?: string | null;
  lockedByName?: string | null;
  dealId?: string | null;
  dealName?: string | null;
}

// ──── Synced Block types ────

export interface SyncedBlockListItem {
  id: string;
  name: string;
  updatedAt: string;
  createdBy: { name: string };
}

// ──── Buyer Analytics types ────

export type { BuyingCommittee, CommitteeMember } from "@/lib/deal-committee";
import type { BuyingCommittee } from "@/lib/deal-committee";

// Single source: the scoring module owns the label union.
export type { IntentLabel } from "@/lib/engagement-score";
import type { IntentLabel } from "@/lib/engagement-score";

export interface SectionEngagement {
  tabId: string;
  tabName: string;
  durationSeconds: number;
  viewCount: number;
  sharePct: number; // share of the visitor's total section time (0–100)
  maxScrollPct: number; // deepest scroll within this section (0 if unknown)
}

export interface BuyerSessionSummary {
  sessionId: string;
  startedAt: string;
  durationSeconds: number;
  hasRecording: boolean;
}

export interface BuyerVisitorRow {
  visitorId: string;
  visitorHash: string; // first 8 chars of hash
  /** Sessions in the selected range */
  sessions: number;
  /** All-time session count */
  totalSessions?: number;
  firstSeenAt: string;
  lastSeenAt: string;
  totalDurationSeconds: number;
  engagementScore: number;
  mostViewedTab: string;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
  intent: IntentLabel;
  contactName?: string | null;
  contactEmail?: string | null;
  sections: SectionEngagement[];
  sessionsList: BuyerSessionSummary[];
}

export interface BuyerAnalyticsSummary {
  totalVisitors: number;
  uniqueReturning: number;
  highIntentCount: number;
  avgScore: number;
}

export interface PageContactRow {
  id: string;
  email: string;
  name: string | null;
  company: string | null;
  refToken: string;
  createdAt: string;
  engagementScore: number;
  totalSessions: number;
  lastSeenAt: string | null;
  intent: IntentLabel | null;
}

export interface BuyerAnalyticsSummary {
  totalVisitors: number;
  uniqueReturning: number;
  highIntentCount: number;
  avgScore: number;
}

// ──── Mutual Action Plan types ────

export interface MapItemData {
  id: string;
  mapId: string;
  title: string;
  ownerType: "seller" | "buyer";
  ownerName: string;
  dueDate: string | null;
  completed: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface MutualActionPlanData {
  id: string;
  pageId: string;
  title: string;
  closeDate: string | null;
  items: MapItemData[];
  createdAt: string;
  updatedAt: string;
}

// ──── Team types ────

export interface TeamMemberData {
  id: string;
  userId: string;
  role: "OWNER" | "MEMBER";
  createdAt: string;
  user: {
    id: string;
    name: string;
    lastName: string;
    email: string;
    avatarUrl: string;
  };
}

export interface TeamInviteData {
  id: string;
  email: string;
  status: "PENDING" | "ACCEPTED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  invitedBy: {
    name: string;
  };
}

// ──── Activity Timeline types ────

export type TimelineEventType =
  | "first_visit"
  | "return_visit"
  | "tab_viewed"
  | "cta_clicked"
  | "form_submitted"
  | "file_downloaded"
  | "link_shared"
  | "map_item_completed"
  /** A contact's personal link opened in a second browser (device / forward) */
  | "link_forwarded"
  /** Someone not on the contact list identified themselves at the email gate */
  | "stakeholder_discovered";

export interface TimelineEvent {
  id: string;
  type: TimelineEventType;
  timestamp: string;
  visitorHash: string | null;
  visitorId: string | null;
  visitorEmail: string | null;
  detail: Record<string, string | number | boolean>;
  isSeller: boolean;
}

export interface TimelineVisitor {
  id: string;
  hash: string;
  email: string | null;
}

/**
 * A workspace-level activity item for the dashboard Recent Activity feed.
 * Same event vocabulary as the per-page timeline, plus the page it belongs to
 * so a row can name and link to the page.
 */
export interface ActivityFeedItem {
  id: string;
  type: TimelineEventType;
  timestamp: string; // ISO
  actorName: string | null; // buyer contact name, if known
  actorEmail: string | null; // buyer contact email, if known
  actorHash: string | null; // short anonymous visitor hash, if no contact
  detail: Record<string, string | number | boolean>;
  page: { id: string; title: string };
}

// ──── Deals types ────

export type DealStatusValue = "OPEN" | "WON" | "LOST";

/** A user-managed board column (Won/Lost are statuses, never stages). */
export interface PipelineStageData {
  id: string;
  name: string;
  order: number;
}

/** The deal pulse: recency + warmth rolled up from every linked room. */
export interface DealEngagementRollupData {
  lastActivityAt: string | null; // ISO; null = no buyer activity yet
  intent: IntentLabel | null; // null = no buyer activity yet
  topScore: number;
}

export interface DealOwnerData {
  id: string;
  name: string;
  lastName: string;
  avatarUrl: string;
}

// Deliberately no slug — deal surfaces never link to the public /p page, so a
// linked PRIVATE room's URL stays behind the page ACL.
export interface DealRoomSummary {
  id: string;
  title: string;
  published: boolean;
}

export interface DealListItem {
  id: string;
  name: string;
  company: { id: string; name: string } | null;
  value: number | null;
  stage: { id: string; name: string };
  /** ISO — when the deal entered its current stage. */
  stageEnteredAt: string;
  status: DealStatusValue;
  expectedCloseDate: string | null; // ISO
  closedAt: string | null; // ISO
  owner: DealOwnerData;
  pages: DealRoomSummary[];
  stakeholderCount: number;
  engagement: DealEngagementRollupData;
  createdAt: string;
  updatedAt: string;
}

export interface DealCommentData {
  id: string;
  body: string;
  createdAt: string; // ISO
  author: DealOwnerData;
}

// ──── Contacts & Companies (canonical buyer-side entities) ────

export interface ContactRow {
  id: string;
  email: string;
  name: string;
  title: string;
  company: { id: string; name: string } | null;
  /** Deals where this email appears as a stakeholder. */
  dealCount: number;
  lastSeenAt: string | null; // ISO — engagement matched by email
  intent: IntentLabel | null;
}

export interface CompanyRow {
  id: string;
  name: string;
  contactCount: number;
  contacts: { id: string; name: string; email: string }[];
  deals: { id: string; name: string; status: DealStatusValue }[];
  openDealCount: number;
  openValue: number;
  engagement: DealEngagementRollupData;
}

export interface DealRoomDetail extends DealRoomSummary {
  views: number;
  visitorCount: number;
  highIntentCount: number;
  lastActivityAt: string | null; // ISO
  /** True when the viewer can't open this room itself (another member's
   * PRIVATE room) — only the title + engagement summary are shown. */
  restricted: boolean;
}

export interface DealStakeholderRow {
  id: string;
  name: string;
  email: string;
  title: string;
  /** Engagement matched by email against PageContact rows on linked rooms. */
  lastSeenAt: string | null; // ISO
  intent: IntentLabel | null;
}

/** A room contact not yet on the deal — one-click add candidate. */
export interface DealStakeholderSuggestion {
  email: string;
  name: string | null;
  company: string | null;
}

/** Read-only mutual-action-plan summary from a linked room. */
export interface DealMapSummary {
  pageId: string;
  pageTitle: string;
  title: string;
  closeDate: string | null; // ISO
  completedCount: number;
  totalCount: number;
  items: {
    id: string;
    title: string;
    ownerType: "seller" | "buyer";
    ownerName: string;
    dueDate: string | null; // ISO
    completed: boolean;
  }[];
}

export interface DealDetailData {
  id: string;
  name: string;
  company: { id: string; name: string } | null;
  value: number | null;
  stage: { id: string; name: string };
  /** ISO — when the deal entered its current stage. */
  stageEnteredAt: string;
  status: DealStatusValue;
  expectedCloseDate: string | null; // ISO
  closedAt: string | null; // ISO
  owner: DealOwnerData;
  teamId: string | null;
  rooms: DealRoomDetail[];
  stakeholders: DealStakeholderRow[];
  stakeholderSuggestions: DealStakeholderSuggestion[];
  actionPlans: DealMapSummary[];
  comments: DealCommentData[];
  engagement: DealEngagementRollupData;
  /** Who on the buyer side is engaged / silent / newly discovered */
  committee: BuyingCommittee;
  /** Last AI activity summary, if one was generated */
  aiSummary: { text: string; generatedAt: string } | null;
  createdAt: string;
}

