import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, FileX } from "lucide-react";
import { defaultDirFor, type PageRow, type PageSort, type SortKey } from "@/lib/analytics-overview";
import { formatDuration, formatRelativeTime } from "@/lib/format-utils";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface Column {
  key: SortKey;
  label: string;
  numeric: boolean;
  /** Hidden below this breakpoint to keep the table readable on narrow screens. */
  className?: string;
}

const COLUMNS: Column[] = [
  { key: "title", label: "Page", numeric: false },
  { key: "views", label: "Views", numeric: true },
  { key: "visitors", label: "Visitors", numeric: true, className: "hidden sm:table-cell" },
  { key: "avgDuration", label: "Avg. time", numeric: true, className: "hidden md:table-cell" },
  { key: "hot", label: "High intent", numeric: true, className: "hidden md:table-cell" },
  { key: "lastViewedAt", label: "Last viewed", numeric: true },
];

function SortHeader({
  column,
  sort,
  hrefFor,
}: {
  column: Column;
  sort: PageSort;
  hrefFor: (sort: PageSort) => string;
}) {
  const active = sort.key === column.key;
  const nextDir = active ? (sort.dir === "asc" ? "desc" : "asc") : defaultDirFor(column.key);
  const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      className={cn(
        "px-4 py-2.5 text-xs font-medium whitespace-nowrap first:pl-5",
        column.numeric ? "text-right" : "text-left",
        column.className
      )}
    >
      <Link
        href={hrefFor({ key: column.key, dir: nextDir })}
        scroll={false}
        className={cn(
          "inline-flex items-center gap-1 rounded-md transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          column.numeric && "flex-row-reverse",
          active ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {column.label}
        <Icon className={cn("h-3 w-3", !active && "opacity-50")} aria-hidden="true" />
      </Link>
    </th>
  );
}

const num = (n: number) => (n > 0 ? n.toLocaleString("en-US") : "—");

/**
 * Per-page analytics. Sorting and paging happen on the server over the full
 * set of pages (headers are links, so the order lives in the URL); each row
 * opens the page's analytics.
 */
export function AnalyticsTable({
  rows,
  sort,
  hrefFor,
}: {
  rows: PageRow[];
  sort: PageSort;
  hrefFor: (sort: PageSort) => string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-border bg-muted/40">
            {COLUMNS.map((c) => (
              <SortHeader key={c.key} column={c} sort={sort} hrefFor={hrefFor} />
            ))}
            <th scope="col" className="w-10 pr-4">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((p) => (
            // The title link is stretched over the whole row so any click opens
            // the page, while keyboard users get a single tab stop per row.
            <tr key={p.id} className="relative group hover:bg-muted/40 transition-colors">
              <td className="pl-5 pr-4 py-3 max-w-0 w-full">
                <div className="flex items-center gap-2 min-w-0">
                  <Link
                    href={`/analytics/${p.id}`}
                    title={p.title}
                    className="block min-w-0 truncate font-medium text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                  >
                    {p.title}
                  </Link>
                  {!p.published && (
                    <Badge variant="neutral" className="shrink-0 rounded-full px-2 py-0 text-3xs">
                      Draft
                    </Badge>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 text-right tabular-nums font-medium text-foreground">{num(p.views)}</td>
              <td className="px-4 py-3 text-right tabular-nums text-foreground hidden sm:table-cell">
                {num(p.visitors)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-muted-foreground whitespace-nowrap hidden md:table-cell">
                {formatDuration(p.avgDuration)}
              </td>
              <td className="px-4 py-3 text-right hidden md:table-cell">
                {p.hot > 0 ? (
                  <Badge variant="success" className="rounded-full px-2 py-0 tabular-nums">
                    {p.hot}
                  </Badge>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap text-xs">
                {p.lastViewedAt ? (
                  <time dateTime={p.lastViewedAt} className="text-foreground">
                    {formatRelativeTime(p.lastViewedAt)}
                  </time>
                ) : (
                  <span className="text-muted-foreground">{p.published ? "Not opened" : "—"}</span>
                )}
              </td>
              <td className="pr-4 py-3 text-right">
                <ChevronRight
                  className="inline h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Empty body for the pages card: no pages at all, or none matching the filter. */
export function AnalyticsTableEmpty({ filtered, clearHref }: { filtered: boolean; clearHref: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 border-t border-border text-center">
      <FileX className="h-7 w-7 text-muted-foreground/50" aria-hidden="true" />
      <p className="text-sm font-medium text-foreground">
        {filtered ? "No pages match this filter" : "No pages yet"}
      </p>
      {filtered ? (
        <Link href={clearHref} className="text-xs font-medium text-primary hover:underline">
          Show all pages
        </Link>
      ) : (
        <p className="text-xs text-muted-foreground">
          Create a page on the{" "}
          <Link href="/dashboard" className="font-medium text-primary hover:underline">
            dashboard
          </Link>{" "}
          and publish it to start collecting analytics.
        </p>
      )}
    </div>
  );
}
