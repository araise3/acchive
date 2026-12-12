import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { RegionLabel } from "@/components/RegionLogo";
import { RosterTimeline } from "@/components/RosterTimeline";
import { TeamLogo } from "@/components/TeamLogo";
import { REGIONS } from "@/lib/players";

// Every partner team's starting five at each VCT event since 2023, all on one page by region.
export function TeamHistory() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    import("@/lib/team-history.json").then((m) => setData(m.default)).catch(() => setError(true));
  }, []);

  // /history#nrg jumps to a team once the charts are in.
  useEffect(() => {
    if (data && location.hash) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
  }, [data]);

  const groups = useMemo(() => {
    if (!data) return [];
    const teams = Object.entries(data.teams).map(([code, t]) => ({ code, ...t }));
    return REGIONS.map((region) => ({
      region,
      teams: teams.filter((t) => t.region === region).sort((a, b) => a.name.localeCompare(b.name, "en")),
    })).filter((g) => g.teams.length);
  }, [data]);

  return (
    <>
      <section className="mb-8">
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Team history</h1>
        <p className="mt-3 max-w-[64ch] text-muted-foreground text-pretty">
          Every Americas, EMEA and Pacific partner team's starting five at each VCT event since 2023. Each column is a seat: a
          new player continues the
          seat of the one they replaced in their role.
        </p>
      </section>

      {error ? (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Couldn't load the team history</EmptyTitle>
              <EmptyDescription>Reload the page to try again.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : !data ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-96 rounded-xl" />)}
        </div>
      ) : (
        <div className="space-y-10">
          {groups.map((g) => (
            <section key={g.region} aria-label={g.region}>
              <h2 className="mb-3 font-heading text-lg font-semibold">
                <RegionLabel region={g.region} className="gap-2 [&_img]:size-4" />
              </h2>
              <div className="grid items-start gap-3 md:grid-cols-2">
                {g.teams.map((t) => (
                  <article key={t.code} id={t.code.toLowerCase()} className="scroll-mt-20 rounded-xl border bg-card p-3">
                    <h3 className="mb-2.5 flex items-center gap-2 text-sm font-medium">
                      <TeamLogo code={t.code} className="-ml-1" />
                      {t.name}
                    </h3>
                    {t.rows.length ? (
                      <RosterTimeline team={t} events={data.events} />
                    ) : (
                      <p className="py-6 text-center text-xs text-muted-foreground">No VCT event yet.</p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
          <p className="text-xs text-muted-foreground text-pretty">
            Seats go to the five players with the most maps at each event; a seat two players shared in one event is split.
            Names link to the player's Liquipedia page, or their vlr.gg profile where there's none; hover one for their role and maps. Results through{" "}
            {new Date(data.through).toLocaleDateString("en", { month: "long", year: "numeric" })}, from vlr.gg match data.
            Chart after the NRG Scrapbook.
          </p>
        </div>
      )}
    </>
  );
}
