import { cn } from "@/lib/utils";

// A team's name, or its short name (the team code) where the full one doesn't fit; never cut off.
// CSS only, so it is right from the first paint at any width or zoom: the box is one line high and
// wraps. When the full name fits, it takes the whole line and squeezes the short one to nothing. When
// it doesn't, it wraps to the hidden second line and the short one fills the first.
// Screen readers always get the full name.
export function TeamName({ name, code, className }) {
  return (
    <span className={cn("flex h-[1lh] min-w-0 flex-1 flex-wrap overflow-hidden whitespace-nowrap", className)}>
      <span aria-hidden="true" className="w-0 min-w-0 grow overflow-hidden select-none">{code || name}</span>
      <span className="shrink-0 grow-[9999]">{name}</span>
    </span>
  );
}
