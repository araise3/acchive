import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRightIcon, CircleXIcon, GlobeIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CountryPicker } from "@/components/CountryPicker";
import { Pager } from "@/components/Pager";
import { PlayersTable, firstSortDir, sortPlayers } from "@/components/PlayersTable";
import { SuggestDialog } from "@/components/SuggestDialog";
import { TeamsView } from "@/components/TeamsView";
import { RegionLabel } from "@/components/RegionLogo";
import { cn } from "@/lib/utils";
import { REGIONS, countriesOf, filterPlayers, prepare, teamsOf } from "@/lib/players";

const PAGE_SIZE = 50;
const REPO = "https://github.com/araise3/prodex";

function initialParams() {
  const p = new URLSearchParams(location.search);
  const region = p.get("region");
  return {
    query: p.get("q") || "",
    region: REGIONS.includes(region) ? region : "",
    country: /^[A-Z]{2}$/.test(p.get("country") || "") ? p.get("country") : "",
    view: p.get("view") === "teams" ? "teams" : "players",
  };
}

// The @max-[…] classes are container queries. Unlike breakpoints, their rem follows the text size set on
// iPhone, so the layout also gives way when the text is large and not only when the screen is narrow.
function SiteHeader() {
  return (
    <header className="@container scroll-edge sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
        <a href="/" className="flex items-center gap-2 rounded-lg font-heading text-base font-semibold pointer-coarse:min-h-11">
          <img src="/favicon.svg" alt="" className="size-6" />
          <span className="@max-[17rem]:sr-only">prodex</span>
        </a>
        <div className="ml-auto flex items-center gap-1">
          {/* the footer links there too */}
          <Button variant="ghost" size="sm" className="@max-[24rem]:hidden" asChild>
            <a href={REPO}>
              GitHub
              <ArrowUpRightIcon className="text-muted-foreground" />
            </a>
          </Button>
          <SuggestDialog>
            <Button size="sm">
              <span className="@max-[14rem]:hidden">Suggest a Pro…</span>
              <span className="hidden @max-[14rem]:inline">Suggest…</span>
            </Button>
          </SuggestDialog>
        </div>
      </div>
    </header>
  );
}

// Same height as the table: a 40px header row, then 48px rows (44 and 56 on touch screens).
function LoadingRows() {
  return (
    <div>
      <div className="h-10 border-b pointer-coarse:h-11" />
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="flex h-12 items-center gap-4 border-b px-4 last:border-b-0 pointer-coarse:h-14">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-32 max-sm:hidden" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="ml-auto h-8 w-14 rounded-full sm:w-32" />
        </div>
      ))}
    </div>
  );
}

function LoadError({ onRetry }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>Unable to Load Players</EmptyTitle>
        <EmptyDescription>Check your internet connection, then try again.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button variant="secondary" onClick={onRetry}>Try Again</Button></EmptyContent>
    </Empty>
  );
}

function NoResults({ term }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><SearchXIcon /></EmptyMedia>
        <EmptyTitle>{term ? `No Results for “${term}”` : "No Pros Match These Filters"}</EmptyTitle>
        <EmptyDescription>Check the spelling or change the filters. If a pro is missing from the list, suggest them.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <SuggestDialog initialHandle={term}>
          <Button variant="secondary">Suggest a Pro…</Button>
        </SuggestDialog>
      </EmptyContent>
    </Empty>
  );
}

// The Players/Teams highlight: one pill under the triggers that slides to the active one. It
// follows the trigger's size too (the labels differ in width), and doesn't slide on first paint.
// It sits inside the list and measures through its own parent (a child's effects run before the
// parent's ref is attached).
function TabsHighlight({ value }) {
  const self = useRef(null);
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const list = self.current?.parentElement;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector('[role="tab"][data-state="active"]');
      if (el) setBox((prev) => ({ left: el.offsetLeft, width: el.offsetWidth, animate: prev !== null }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => ro.disconnect();
  }, [value]);
  return (
    <span
      ref={self}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-y-0.5 left-0 rounded-full bg-segment shadow-sm contrast-more:border",
        !box && "invisible",
        box?.animate && "motion-safe:transition-[translate,width] motion-safe:duration-200 motion-safe:ease-(--ease-out)"
      )}
      style={box ? { translate: `${box.left}px 0`, width: box.width } : undefined}
    />
  );
}

export default function App() {
  const init = useMemo(initialParams, []);
  const [data, setData] = useState(null); // { players, version }
  const [error, setError] = useState(false);
  const [view, setView] = useState(init.view);
  const [query, setQuery] = useState(init.query);
  const [region, setRegion] = useState(init.region);
  const [country, setCountry] = useState(init.country);
  const [partnersOnly, setPartnersOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(null); // null = best match / partner players first; else { key, dir }
  const search = useRef(null);
  const listTop = useRef(null);

  const load = () => {
    setError(false);
    fetch("/api/players")
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then((body) => setData({ players: prepare(body.players), version: body.version }))
      .catch(() => setError(true));
  };
  useEffect(load, []);

  // Focus the search on load with a mouse and keyboard only: on a phone it would open the keyboard over the page.
  useEffect(() => {
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) search.current?.focus();
  }, []);

  // "/" focuses the search
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.target.closest?.("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      search.current?.focus();
      search.current?.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // keep filters shareable in the URL; any filter change goes back to page 1
  useEffect(() => {
    const u = new URL(location.href);
    const set = (k, v) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    set("q", query.trim());
    set("region", region);
    set("country", country);
    set("view", view === "teams" ? "teams" : "");
    history.replaceState(null, "", u);
    setPage(1);
  }, [query, region, country, partnersOnly, view, sort]);

  const players = data?.players || [];
  const filters = { query, region, country, partnersOnly };
  const results = useMemo(() => sortPlayers(filterPlayers(players, filters), sort), [players, query, region, country, partnersOnly, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  // header click: first direction (ascending; descending for numbers), then the other, then the default order
  const onSort = (key) =>
    setSort((s) => {
      const first = firstSortDir(key);
      if (s?.key !== key) return { key, dir: first };
      return s.dir === first ? { key, dir: first === "asc" ? "desc" : "asc" } : null;
    });
  const teams = useMemo(() => teamsOf(players, filters), [players, query, region, country]); // eslint-disable-line react-hooks/exhaustive-deps
  const countries = useMemo(() => countriesOf(players), [players]);
  const stats = useMemo(
    () => ({
      accounts: players.reduce((n, p) => n + (p.accounts?.length || 0), 0),
      teams: new Set(players.filter((p) => p.partner).map((p) => p.teamCode)).size,
    }),
    [players],
  );

  const term = query.trim();
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const pageRows = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // New page: jump (no smooth scroll, paging is frequent) back to the top of the list if it's scrolled out of view.
  const changePage = (n) => {
    setPage(n);
    if (listTop.current && listTop.current.getBoundingClientRect().top < 0) listTop.current.scrollIntoView({ block: "start" });
  };

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-12">
        <section className="@container mb-8">
          <h1 className="font-heading text-[min(2.125rem,16vw)] leading-[1.2] font-bold tracking-tight text-balance sm:text-4xl">Find any pro's real tracker.gg</h1>
          <p className="mt-3 max-w-[60ch] text-base text-muted-foreground text-pretty">
            Fans often play under their favorite pro's name. Every account here is matched to the player, so the link takes you to
            the real one.
          </p>
          {data ? (
            <dl className="mt-6 grid w-full max-w-md grid-cols-3 divide-x rounded-2xl bg-card py-3 contrast-more:border @max-[16rem]:grid-cols-1 @max-[16rem]:gap-3 @max-[16rem]:divide-x-0">
              {[
                [players.length, "Pros"],
                [stats.accounts, "Accounts"],
                [stats.teams, "Partner Teams"],
              ].map(([n, label]) => (
                <div key={label} className="flex flex-col-reverse justify-end gap-0.5 px-4">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-heading text-2xl font-semibold tracking-tight tabular-nums">{n.toLocaleString("en")}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <Skeleton className="mt-6 h-[74px] w-full max-w-md rounded-2xl" />
          )}
        </section>

        <Tabs value={view} onValueChange={setView} className="gap-4">
          <div ref={listTop} className="@container flex scroll-mt-20 flex-col gap-3">
            <InputGroup className="h-11 bg-card">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                ref={search}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}
                placeholder={view === "teams" ? "Search Teams or Pros" : "Search Pros or Teams"}
                aria-label="Search pros or teams"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="search"
                spellCheck={false}
                className="text-ellipsis text-base md:pointer-fine:text-base [&::-webkit-search-cancel-button]:hidden"
              />
              <InputGroupAddon align="inline-end">
                {query ? (
                  <InputGroupButton size="icon-xs" aria-label="Clear search" title="Clear" className="-mr-1.5 text-muted-foreground" onClick={() => { setQuery(""); search.current?.focus(); }}><CircleXIcon /></InputGroupButton>
                ) : (
                  <Kbd className="max-sm:hidden">/</Kbd>
                )}
              </InputGroupAddon>
            </InputGroup>

            <div className="flex flex-wrap items-center gap-2">
              <TabsList className="relative grid grid-cols-2 bg-muted max-sm:w-full">
                <TabsHighlight value={view} />
                {[["players", "Players"], ["teams", "Teams"]].map(([value, label]) => (
                  <TabsTrigger key={value} value={value}>{label}</TabsTrigger>
                ))}
              </TabsList>
              <Select value={region || "all"} onValueChange={(v) => setRegion(v === "all" ? "" : v)}>
                <SelectTrigger className="w-[calc(50%-0.25rem)] text-left sm:w-42 @max-xs:w-full *:data-[slot=select-value]:flex-1" aria-label="Region">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="start">
                  <SelectGroup>
                    <SelectItem value="all"><span className="inline-flex items-center gap-2"><GlobeIcon className="text-muted-foreground" />All Regions</span></SelectItem>
                    {REGIONS.map((r) => <SelectItem key={r} value={r}><RegionLabel region={r} /></SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <div className="w-[calc(50%-0.25rem)] sm:w-auto @max-xs:w-full">
                <CountryPicker countries={countries} value={country} onChange={setCountry} />
              </div>
              {view === "players" && (
                <Label className="cursor-pointer gap-2.5 font-normal max-sm:h-11 max-sm:w-full max-sm:justify-between max-sm:rounded-full max-sm:bg-card max-sm:pr-2.5 max-sm:pl-3.5 contrast-more:max-sm:border sm:ml-auto sm:h-9">
                  Partners Only
                  <Switch checked={partnersOnly} onCheckedChange={setPartnersOnly} />
                </Label>
              )}
            </div>
          </div>

          <TabsContent value="players">
            <Card className="gap-0 py-0">
              <CardHeader className="flex flex-wrap items-center justify-between gap-x-4 border-b py-3 [.border-b]:pb-3">
                <CardDescription aria-live="polite">
                  {!data ? error ? "Player list unavailable" : "Loading players…" : results.length === 0 ? "No matches" : `${results.length} ${results.length === 1 ? "pro" : "pros"}${term ? ` matching “${term}”` : ""}`}
                </CardDescription>
                {pageCount > 1 && <CardDescription className="tabular-nums">Page {page} of {pageCount}</CardDescription>}
              </CardHeader>
              <CardContent className="px-0">
                {error ? (
                  <LoadError onRetry={load} />
                ) : !data ? (
                  <LoadingRows />
                ) : results.length === 0 ? (
                  <NoResults term={term} />
                ) : (
                  <PlayersTable players={pageRows} sort={sort} onSort={onSort} />
                )}
              </CardContent>
              {pageCount > 1 && (
                <CardFooter className="justify-center border-t py-3 [.border-t]:pt-3">
                  <Pager page={page} total={pageCount} onChange={changePage} />
                </CardFooter>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="teams">
            {error ? (
              <Card><LoadError onRetry={load} /></Card>
            ) : !data ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
              </div>
            ) : teams.length === 0 ? (
              <Card><NoResults term={term} /></Card>
            ) : (
              <TeamsView teams={teams} query={query} />
            )}
          </TabsContent>
        </Tabs>

        <Separator className="mt-14 mb-6" />
        <footer className="grid max-w-[65ch] gap-1.5 text-sm text-muted-foreground text-pretty">
          <p>Some profiles are private on tracker.gg until the player makes them public there. Riot IDs change, so links follow each account to its current one, checked every few hours.</p>
          <p>
            Data: <a className="text-primary underline underline-offset-2" href={REPO}>prodex</a> (CC BY 4.0). Not affiliated with Riot
            Games or Tracker Network.
          </p>
        </footer>
      </main>
      <Toaster theme="system" position="bottom-center" mobileOffset={{ bottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }} />
    </>
  );
}
