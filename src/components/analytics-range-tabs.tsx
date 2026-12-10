import Link from "next/link";
import { cn } from "@/lib/utils";

export interface SegmentOption {
  value: string;
  label: string;
  href: string;
}

/**
 * Link-based segmented control for URL state (reporting window, status
 * filter): refresh, Back and shared links restore the selection.
 */
export function SegmentedLinks({
  options,
  value,
  label,
  className,
}: {
  options: SegmentOption[];
  value: string;
  /** Accessible name for the group, e.g. "Reporting period". */
  label: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "inline-flex items-center rounded-lg border border-border bg-card p-0.5 text-xs font-medium",
        className
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Link
            key={o.value}
            href={o.href}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-muted text-foreground shadow-elevation-1"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}
