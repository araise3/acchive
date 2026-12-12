import { cn } from "@/lib/utils";

// One team's roster history, kept as minimal as a roster sheet (data: scripts/build-team-history.mjs,
// after the NRG Scrapbook's chart). A row per event, a column per starting seat. A seat is a
// succession chain: whoever takes over a seat continues its column. A tenure across consecutive
// events is one block, named at its foot; a seat two players shared in one event is split.

const ROW = 20; // px per row, and per occupant of a split seat


// Blocks per column: consecutive rows with the same player in the seat merge. In a hand-off row
// (two occupants) the block belongs to whoever keeps the seat longest afterwards.
function seatBlocks(rows, seats) {
  const blocks = [];
  for (let c = 0; c < seats; c++) {
    for (let i = 0; i < rows.length; ) {
      if (!rows[i].seats[c]) { i++; continue; }
      const runOf = (player) => {
        let n = 0;
        while (i + 1 + n < rows.length && rows[i + 1 + n].seats[c]?.primary === player) n++;
        return n;
      };
      let primary = rows[i].seats[c].primary;
      let run = runOf(primary);
      for (const [player] of rows[i].seats[c].occupants) {
        if (player !== primary && runOf(player) > run) { primary = player; run = runOf(player); }
      }
      blocks.push({ column: c, row: i, span: run + 1, primary });
      i += run + 1;
    }
  }
  return blocks;
}

const maps = (n) => `${n} ${n === 1 ? "map" : "maps"}`;
const tip = (player, parts, roles) => [player, roles[player], maps(parts.reduce((n, [, m]) => n + m, 0))].filter(Boolean).join(", ");

// A block cut into contiguous one-player regions, each named at its foot.
function regionsOf(seats, primary, heights) {
  const regions = [];
  seats.forEach((seat, k) => {
    const parts = seat.occupants.length === 1
      ? [{ player: primary, height: heights[k], parts: [seat.occupants[0]] }]
      : seat.occupants.map((o) => ({ player: o[0], parts: [o], height: o[0] === primary ? heights[k] - (seat.occupants.length - 1) * ROW : ROW }));
    for (const part of parts) {
      const last = regions.at(-1);
      if (last?.player === part.player) { last.height += part.height; last.parts = [...last.parts, ...part.parts]; }
      else regions.push({ ...part });
    }
  });
  return regions;
}

export function RosterTimeline({ team, events }) {
  const rows = team.rows;
  const seats = rows[0].seats.length;
  const colors = team.colors; // a spreadsheet-like colour per player, picked when the data is built
  // A row is as tall as its most-split seat.
  const heights = rows.map((r) => ROW * Math.max(1, ...r.seats.map((s) => s?.occupants.length ?? 1)));
  const year = (i) => events[rows[i].event].date?.slice(0, 4);

  return (
    <div
      className="grid gap-px text-[11px] leading-none"
      style={{ gridTemplateColumns: `5.25rem repeat(${seats}, minmax(0, 1fr))`, gridTemplateRows: heights.map((h) => `${h}px`).join(" ") }}
      role="table"
      aria-label={`${team.name} roster history, one row per event`}
    >
      {rows.map((row, i) => {
        const event = events[row.event];
        const newYear = i === 0 || year(i) !== year(i - 1);
        return (
          <div
            key={row.event}
            role="rowheader"
            title={event.name}
            style={{ gridColumn: 1, gridRow: i + 1 }}
            className={cn("flex items-center gap-1 pr-1.5 text-muted-foreground", event.international && "text-foreground")}
          >
            <span className="truncate">{event.label}</span>
            {newYear && <span className="ml-auto shrink-0 tabular-nums text-muted-foreground/60">’{year(i)?.slice(2)}</span>}
          </div>
        );
      })}
      {seatBlocks(rows, seats).map(({ column, row, span, primary }) => (
        <div
          key={`${column}:${row}`}
          role="cell"
          style={{ gridColumn: column + 2, gridRow: `${row + 1} / span ${span}` }}
          className="flex min-w-0 flex-col gap-px"
        >
          {regionsOf(rows.slice(row, row + span).map((r) => r.seats[column]), primary, heights.slice(row, row + span)).map((r, k) => (
            <a
              key={k}
              href={team.links[r.player] ?? `/?q=${encodeURIComponent(r.player)}`}
              target={team.links[r.player] ? "_blank" : undefined}
              rel={team.links[r.player] ? "noopener" : undefined}
              title={tip(r.player, r.parts, team.roles)}
              style={{ background: colors[r.player], flex: `${r.height} 1 0px` }}
              className="flex min-h-0 items-end overflow-hidden px-1.5 pb-1 font-medium text-black hover:underline"
            >
              <span className="truncate">{r.player}</span>
            </a>
          ))}
        </div>
      ))}
    </div>
  );
}
