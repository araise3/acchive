import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { cn } from "@/lib/utils";

// 1 … 4 5 6 … 12. Always seven slots, so Next and Previous stay under the pointer while paging.
function pages(current, total) {
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (total <= 7) return range(1, total);
  if (current <= 4) return [...range(1, 5), "gap-end", total];
  if (current >= total - 3) return [1, "gap-start", ...range(total - 4, total)];
  return [1, "gap-start", current - 1, current, current + 1, "gap-end", total];
}

export function Pager({ page, total, onChange }) {
  if (total <= 1) return null;
  const go = (n) => (e) => { e.preventDefault(); if (n >= 1 && n <= total) onChange(n); };
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="#" onClick={go(page - 1)} aria-disabled={page === 1} tabIndex={page === 1 ? -1 : undefined} className={cn("pointer-coarse:h-10 pointer-coarse:px-3!", page === 1 && "pointer-events-none opacity-50")} />
        </PaginationItem>
        {pages(page, total).map((n) =>
          typeof n === "string" ? (
            <PaginationItem key={n} className="max-sm:hidden"><PaginationEllipsis /></PaginationItem>
          ) : (
            <PaginationItem key={n} className={n !== page ? "max-sm:hidden" : ""}>
              <PaginationLink href="#" aria-label={`Page ${n}`} isActive={n === page} onClick={go(n)}>{n}</PaginationLink>
            </PaginationItem>
          ),
        )}
        <PaginationItem>
          <PaginationNext href="#" onClick={go(page + 1)} aria-disabled={page === total} tabIndex={page === total ? -1 : undefined} className={cn("pointer-coarse:h-10 pointer-coarse:px-3!", page === total && "pointer-events-none opacity-50")} />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
