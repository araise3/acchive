import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AccountActions } from "@/components/AccountActions";
import { Flag } from "@/components/Flag";
import { TeamLogo } from "@/components/TeamLogo";
import { RegionLabel } from "@/components/RegionLogo";
import { fold } from "@/lib/players";

// One card per VCT partner team with each player's tracker links.
export function TeamsView({ teams, query }) {
  const term = fold(query.trim());
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {teams.map((t) => (
        <Card key={t.code} className="@container gap-2 pb-2">
          <CardHeader className="flex flex-wrap items-center gap-3">
            <TeamLogo code={t.code} size="lg" />
            <div className="grid min-w-0 flex-[1_1_6rem] gap-0.5">
              <CardTitle className="truncate" title={t.name}>{t.name}</CardTitle>
              <CardDescription><RegionLabel region={t.region} className="gap-1.5 [&_img]:size-3.5" /></CardDescription>
            </div>
            <Badge variant="secondary" className="mr-1 tabular-nums @max-[14rem]:hidden" title={`${t.players.length} ${t.players.length === 1 ? "player" : "players"} listed`}>{t.players.length}</Badge>
          </CardHeader>
          <CardContent className="pr-2">
            {/* with very large text the buttons wrap under the name instead of squeezing it out */}
            <ul className="flex flex-col divide-y">
              {t.players.map((p) => (
                <li
                  key={p.handle}
                  className={
                    "flex min-h-11 flex-wrap items-center justify-end gap-x-2.5 pr-1 pointer-coarse:pr-0" +
                    (term && p._handle.includes(term) ? " font-semibold text-primary" : "")
                  }
                >
                  <Flag code={p.countryCode} />
                  <span className="min-w-0 flex-[1_1_5rem] truncate text-sm" title={p.handle}>{p.handle}</span>
                  <AccountActions player={p} compact />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
