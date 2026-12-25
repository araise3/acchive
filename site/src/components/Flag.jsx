import { GlobeIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { countryName } from "@/lib/players";

// SVG flags from the flag-icons package (bundled, so they render at once and look the same everywhere).
// 20x14, not 20x15: an even height centres on a whole pixel in rows of even height. At 15px the flag
// sat at x.5px and visibly jumped when a menu's open animation ended and it snapped to the grid.
//
// The flag sits on a text baseline, not in the middle of the row: the wrapper is a line of text, so it
// lands where the name next to it does, and the flag covers the capitals (10px high) plus 2px over
// and under; the negative margins keep it from stretching the line. Centred in the row, flag and text
// were rounded to whole pixels separately, and zoomed out the flag ended up a pixel low. The library's
// own :before (a space) is off: it gave the flag a baseline of its own, with the same result.
export function Flag({ code, className }) {
  const name = countryName(code);
  const known = code && /^[A-Z]{2}$/.test(code);
  return (
    <span className={cn("block shrink-0", className)}>
      {known ? (
        <span
          role="img"
          aria-label={name}
          title={name}
          className={`fi fi-${code.toLowerCase()} -my-0.5 inline-block! h-3.5! w-5! align-baseline before:hidden rounded-[3px] bg-cover! shadow-[0_0_0_1px_rgb(255_255_255/0.08)]`}
        />
      ) : (
        <span role="img" aria-label={name} title={name} className="-my-0.5 inline-block h-3.5 w-5 overflow-hidden align-baseline rounded-[3px] bg-muted text-muted-foreground">
          <GlobeIcon className="mx-auto my-px block size-3" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
