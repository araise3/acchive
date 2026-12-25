import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRightIcon, GlobeIcon, ListIcon, SearchIcon, SearchXIcon, UsersIcon } from "lucide-react";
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
import { PlayersTable, firstSortDir, parseSort, sortPlayers } from "@/components/PlayersTable";
import { SuggestDialog } from "@/components/SuggestDialog";
import { TeamsView } from "@/components/TeamsView";
import { RegionLabel } from "@/components/RegionLogo";
import { cn } from "@/lib/utils";
import { REGIONS, countriesOf, filterPlayers, prepare, teamsOf } from "@/lib/players";

const PAGE_SIZE = 50;
const NO_PLAYERS = [];
const REPO = "https://github.com/araise3/acchive";

function initialParams() {
  const p = new URLSearchParams(location.search);
  const region = p.get("region");
  return {
    query: p.get("q") || "",
    region: REGIONS.includes(region) ? region : "",
    country: /^[A-Z]{2}$/.test(p.get("country") || "") ? p.get("country") : "",
    partnersOnly: p.get("partners") === "1",
    sort: parseSort(p.get("sort")),
    view: p.get("view") === "teams" ? "teams" : "players",
  };
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur supports-backdrop-filter:bg-background/60">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-3 sm:px-6">
        <a href="/" aria-label="acchive" className="flex items-center gap-2 font-heading font-semibold">
          <img src="/favicon.svg" alt="" className="size-6" />
          {/* acc + archive: the tinted "acc" shows how to read the name */}
          <span aria-hidden="true"><span className="text-[#dcc9a3]">acc</span>hive</span>
        </a>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" className="pointer-coarse:h-9" asChild>
            <a href={REPO} target="_blank" rel="noopener">
              GitHub
              <ArrowUpRightIcon className="text-muted-foreground" />
            </a>
          </Button>
          <SuggestDialog>
            <Button size="sm" className="pointer-coarse:h-9">Suggest a pro</Button>
          </SuggestDialog>
        </div>
      </div>
    </header>
  );
}

// Same height as the table: a 40px header row, then 48px rows.
function LoadingRows() {
  return (
    <div>
      <div className="h-10 border-b" />
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="flex h-12 items-center gap-4 border-b px-3 last:border-b-0 sm:px-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-32 max-sm:hidden" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="ml-auto h-7 w-14 sm:w-32" />
        </div>
      ))}
    </div>
  );
}

// Nothing to show, and the way out: drop the filters when they hide a match, look in Players when the
// search only misses on Teams (partner teams only), else suggest the pro.
function NoResults({ term, teams, filtered, unfilteredCount, playersCount, onClearFilters, onShowPlayers }) {
  const what = teams ? "partner team" : "pro";
  const title = term ? `No ${what} matching “${term}”${filtered ? " with these filters" : ""}` : `No ${what}s with these filters`;
  const inPlayers = teams && playersCount > 0;
  const hidden = filtered && unfilteredCount > 0;
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><SearchXIcon /></EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>
          {inPlayers
            ? `Teams shows partner teams only. ${playersCount === 1 ? "1 pro matches" : `${playersCount} pros match`} in Players.`
            : hidden
              ? `Without the filters there ${unfilteredCount === 1 ? "is 1 match" : `are ${unfilteredCount} matches`}.`
              : "They may not be in the list yet. Know their account? Send it to us."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        {inPlayers && <Button variant="outline" size="sm" className="pointer-coarse:h-9" onClick={onShowPlayers}>Show in Players</Button>}
        {filtered && <Button variant="outline" size="sm" className="pointer-coarse:h-9" onClick={onClearFilters}>Clear filters</Button>}
        {!inPlayers && !hidden && (
          <SuggestDialog initialHandle={term}>
            <Button variant="outline" size="sm" className="pointer-coarse:h-9">Suggest a pro</Button>
          </SuggestDialog>
        )}
      </EmptyContent>
    </Empty>
  );
}

function LoadError({ onRetry }) {
  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyTitle>Couldn't load the player list</EmptyTitle>
        <EmptyDescription>Check your connection, or try again in a minute.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" className="pointer-coarse:h-9" onClick={onRetry}>Try again</Button>
      </EmptyContent>
    </Empty>
  );
}

// The Players/Teams highlight: one pill under the triggers that slides to the active one. It
// follows the trigger's size too (the labels differ in width), and doesn't slide on first paint. The
// edge in front moves faster than the one behind, so the pill stretches toward where it's going.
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
      if (!el) return;
      const left = el.offsetLeft;
      const right = list.clientWidth - left - el.offsetWidth;
      setBox((prev) => (prev?.left === left && prev.right === right ? prev : { left, right, from: prev && (left > prev.left ? "left" : "right") }));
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
        "pointer-events-none absolute inset-y-0.5 rounded-md bg-muted dark:bg-input",
        !box && "invisible",
        box?.from && "motion-safe:transition-[left,right] motion-safe:ease-(--ease-out)",
        box?.from === "left" && "motion-safe:[transition-duration:380ms,220ms]",
        box?.from === "right" && "motion-safe:[transition-duration:220ms,380ms]"
      )}
      style={box ? { left: box.left, right: box.right } : undefined}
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
  const [partnersOnly, setPartnersOnly] = useState(init.partnersOnly);
  const [sort, setSort] = useState(init.sort); // null = best match / partner players first; else { key, dir }
  // What the list shows. It may lag a moment behind the controls: the switch, the search and the menus
  // react at once, and the list follows when it is ready instead of holding them up.
  const list = useDeferredValue(useMemo(() => ({ query, region, country, partnersOnly, sort }), [query, region, country, partnersOnly, sort]));
  const [paging, setPaging] = useState({ list, page: 1 });
  const page = paging.list === list ? paging.page : 1; // another list starts at page 1
  const search = useRef(null);
  const listTop = useRef(null);

  const load = useCallback(() => {
    setError(false);
    fetch("/api/players")
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then((body) => setData({ players: prepare(body.players), version: body.version }))
      .catch(() => setError(true));
  }, []);
  useEffect(load, [load]);

  // Focus the search on load with a mouse and keyboard only: on a phone it would open the keyboard over the page.
  useEffect(() => {
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) search.current?.focus();
  }, []);

  // "/" focuses the search, unless something is open on top of the page (the form, a menu, a dropdown)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, [contenteditable]")) return;
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      e.preventDefault();
      search.current?.focus();
      search.current?.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // keep filters shareable in the URL
  useEffect(() => {
    const u = new URL(location.href);
    const set = (k, v) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    set("q", query.trim());
    set("region", region);
    set("country", country);
    set("partners", partnersOnly ? "1" : "");
    set("sort", sort ? `${sort.key}-${sort.dir}` : "");
    set("view", view === "teams" ? "teams" : "");
    history.replaceState(null, "", u);
  }, [query, region, country, partnersOnly, view, sort]);

  const players = data?.players || NO_PLAYERS;
  const results = useMemo(() => sortPlayers(filterPlayers(players, list), list.sort), [players, list]);
  // header click: first direction (ascending; descending for numbers), then the other, then the default order
  const onSort = useCallback((key) =>
    setSort((s) => {
      const first = firstSortDir(key);
      if (s?.key !== key) return { key, dir: first };
      return s.dir === first ? { key, dir: first === "asc" ? "desc" : "asc" } : null;
    }), []);
  const teams = useMemo(() => teamsOf(players, list), [players, list]);
  // only countries that give a result with the other filters, counted the same way (Teams is partner teams only)
  const countries = useMemo(
    () => countriesOf(filterPlayers(players, { query: "", region: list.region, country: "", partnersOnly: list.partnersOnly || view === "teams" }), list.country),
    [players, list.region, list.country, list.partnersOnly, view],
  );
  const stats = useMemo(
    () => ({
      accounts: players.reduce((n, p) => n + (p.accounts?.length || 0), 0),
      teams: new Set(players.filter((p) => p.partner).map((p) => p.teamCode)).size,
    }),
    [players],
  );

  const term = list.query.trim();
  const isTeams = view === "teams";
  const filtered = !!(list.region || list.country || (list.partnersOnly && !isTeams));
  const noResults = () => {
    const open = { query: list.query, region: "", country: "", partnersOnly: false };
    return (
      <NoResults
        term={term}
        teams={isTeams}
        filtered={filtered}
        unfilteredCount={filtered ? (isTeams ? teamsOf(players, open) : filterPlayers(players, open)).length : 0}
        playersCount={isTeams ? filterPlayers(players, { ...list, partnersOnly: false }).length : 0}
        onClearFilters={() => { setRegion(""); setCountry(""); if (!isTeams) setPartnersOnly(false); }}
        onShowPlayers={() => { setPartnersOnly(false); changeView("players"); }}
      />
    );
  };
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const pageRows = useMemo(() => results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [results, page]);
  const changeView = (v) => { setView(v); setPaging({ list, page: 1 }); };
  // New page: jump (no smooth scroll, paging is frequent) back to the top of the list if it's scrolled out of view.
  const changePage = (n) => {
    setPaging({ list, page: n });
    if (listTop.current && listTop.current.getBoundingClientRect().top < 0) listTop.current.scrollIntoView({ block: "start" });
  };

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-3 pt-10 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-14">
        <section className="mb-8">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Find any pro's real tracker.gg</h1>
          <p className="mt-3 max-w-[60ch] text-muted-foreground text-pretty">
            Fans often play under their favorite pro's name. Every account here is matched to the player, so the link takes you to
            the real one.
          </p>
          {data || error ? (
            <dl className="mt-6 grid w-full max-w-md grid-cols-3 divide-x rounded-xl border bg-card">
              {[
                [players.length, "Pros"],
                [stats.accounts, "Accounts"],
                [stats.teams, "Partner teams"],
              ].map(([n, label]) => (
                <div key={label} className="flex flex-col-reverse gap-0.5 px-4 py-3">
                  <dt className="truncate text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-heading text-2xl font-semibold tracking-tight tabular-nums">{data ? n.toLocaleString("en") : "–"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <Skeleton className="mt-6 h-[74px] w-full max-w-md rounded-xl" />
          )}
        </section>

        <Tabs value={view} onValueChange={changeView} className="gap-4">
          <div ref={listTop} className="flex scroll-mt-20 flex-col gap-3">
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
                placeholder={view === "teams" ? "Search a team or pro" : "Search a pro or team"}
                aria-label="Search pros or teams"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="search"
                spellCheck={false}
                // the Clear button does this; the browser's own X next to it was a second one
                className="text-base [&::-webkit-search-cancel-button]:hidden"
              />
              <InputGroupAddon align="inline-end">
                {query ? (
                  <InputGroupButton size="xs" className="motion-enter [--rise:0px]" onClick={() => { setQuery(""); search.current?.focus(); }}>Clear</InputGroupButton>
                ) : (
                  <Kbd className="max-sm:hidden">/</Kbd>
                )}
              </InputGroupAddon>
            </InputGroup>

            <div className="flex flex-wrap items-center gap-2">
              <TabsList className="relative border border-input bg-transparent p-0.5 group-data-horizontal/tabs:h-9 dark:bg-input/30">
                <TabsHighlight value={view} />
                {[["players", ListIcon, "Players"], ["teams", UsersIcon, "Teams"]].map(([value, Icon, label]) => (
                  <TabsTrigger
                    key={value}
                    value={value}
                    className="relative h-full rounded-md px-2.5 font-normal data-active:bg-transparent data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-transparent"
                  >
                    <Icon />{label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <Separator orientation="vertical" className="mx-1 h-5! max-sm:hidden" />
              <Select value={region || "all"} onValueChange={(v) => setRegion(v === "all" ? "" : v)}>
                <SelectTrigger className="w-[calc(50%-0.25rem)] text-left data-[size=default]:h-9 sm:w-40 *:data-[slot=select-value]:flex-1" aria-label="Region">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="start">
                  <SelectGroup>
                    <SelectItem value="all"><span className="inline-flex items-center gap-2"><GlobeIcon className="text-muted-foreground" />All regions</span></SelectItem>
                    {REGIONS.map((r) => <SelectItem key={r} value={r}><RegionLabel region={r} /></SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <div className="w-[calc(50%-0.25rem)] sm:w-auto">
                <CountryPicker countries={countries} value={country} onChange={setCountry} />
              </div>
              {view === "players" && (
                <Label className="h-9 cursor-pointer gap-2.5 rounded-md border border-input px-3 font-normal text-muted-foreground shadow-xs transition-colors hover:bg-muted/50 has-data-checked:text-foreground has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 max-sm:w-full sm:ml-auto">
                  <Switch checked={partnersOnly} onCheckedChange={setPartnersOnly} />
                  Partners only
                </Label>
              )}
            </div>
          </div>

          <TabsContent value="players">
            <Card className="gap-0 py-0">
              <CardHeader className="flex items-center justify-between border-b py-3 [.border-b]:pb-3">
                <CardDescription aria-live="polite">
                  {error ? "Not loaded" : !data ? "Loading players…" : results.length === 0 ? "No matches" : `${results.length} ${results.length === 1 ? "pro" : "pros"}${term ? ` matching “${term}”` : ""}`}
                </CardDescription>
                {pageCount > 1 && <CardDescription className="tabular-nums">Page {page} of {pageCount}</CardDescription>}
              </CardHeader>
              <CardContent className="px-0">
                {error ? (
                  <LoadError onRetry={load} />
                ) : !data ? (
                  <LoadingRows />
                ) : results.length === 0 ? (
                  noResults()
                ) : (
                  <PlayersTable players={pageRows} page={page} sort={list.sort} onSort={onSort} />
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
                {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
              </div>
            ) : teams.length === 0 ? (
              <Card>{noResults()}</Card>
            ) : (
              <TeamsView teams={teams} query={list.query} />
            )}
          </TabsContent>
        </Tabs>

        <Separator className="mt-14 mb-6" />
        <footer className="grid max-w-[65ch] gap-1.5 text-sm text-muted-foreground text-pretty">
          <p>Some profiles are private on tracker.gg until the player makes them public there. Riot IDs change, so links follow each account to its current one, checked every few hours.</p>
          <p>
            Data: <a className="text-foreground underline" href={REPO} target="_blank" rel="noopener">acchive</a> (CC BY 4.0). Not affiliated with Riot
            Games or Tracker Network.
          </p>
        </footer>
      </main>
      <Toaster theme="dark" position="bottom-center" mobileOffset={{ bottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }} />
    </>
  );
}
