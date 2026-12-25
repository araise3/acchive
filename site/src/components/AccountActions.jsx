import { ArrowUpRightIcon, CopyIcon, EllipsisIcon, FingerprintIcon, LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { copyPlayerLink, copyPuuid, copyRiotId } from "@/lib/account";

// tracker.gg press-kit logo (2878×512 wordmark; its left 512×512 is the square mark)
// The wordmark's letters are white, so light backgrounds get a copy with dark ones.
export function TrackerLogo({ compact }) {
  return (
    <picture className="contents">
      {!compact && <source srcSet="/tracker-gg-light.svg" media="(prefers-color-scheme: light)" />}
      <img src="/tracker-gg.svg" alt="" className={compact ? "size-4 object-cover object-left" : "h-3.5 w-auto"} />
    </picture>
  );
}

// Straight to tracker.gg when the Worker sent the account's current Riot ID; otherwise /go/<puuid>,
// which looks it up and redirects.
const trackerHref = (acc) =>
  acc.riotId ? `https://tracker.gg/valorant/profile/riot/${encodeURIComponent(acc.riotId)}/overview` : "/go/" + acc.puuid;

// tracker.gg button for the main account, and a menu with alt accounts, Copy Riot ID, Copy PUUID and Copy link.
// compact: the square logo only (team cards); rows switch to it on phones.
export function AccountActions({ player, compact = false, onRiotId }) {
  const accounts = player.accounts || [];
  if (!accounts.length) return null;
  const main = accounts[0];

  return (
    <div role="group" aria-label={`${player.handle}'s accounts`} className="flex shrink-0 items-center sm:gap-1">
      <Button variant={compact ? "ghost" : "secondary"} size={compact ? "icon-sm" : "sm"} className={compact ? undefined : "max-sm:w-11 max-sm:bg-transparent max-sm:px-0 pointer-coarse:max-sm:px-0"} asChild>
        <a href={trackerHref(main)} target="_blank" rel="noopener" aria-label={`Open ${player.handle} on Tracker.gg`} title="Open on Tracker.gg">
          {compact ? (
            <TrackerLogo compact />
          ) : (
            <>
              {/* phones get the square mark so the team name has room */}
              <span className="contents sm:hidden"><TrackerLogo compact /></span>
              <span className="contents max-sm:hidden"><TrackerLogo /><ArrowUpRightIcon className="text-muted-foreground" /></span>
            </>
          )}
        </a>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="max-sm:w-9 pointer-coarse:max-sm:w-9" aria-label={`More for ${player.handle}`} title="More">
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuGroup>
            {accounts.map((acc, i) => (
              <DropdownMenuItem key={acc.puuid} asChild>
                <a href={trackerHref(acc)} target="_blank" rel="noopener">
                  <TrackerLogo compact />
                  {i === 0 ? "Main Account" : `Alt Account ${i}`}
                  <ArrowUpRightIcon className="ml-auto text-muted-foreground" />
                </a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onSelect={async () => {
                const id = await copyRiotId(player.handle, main.puuid, main.riotId);
                if (id) onRiotId?.(id);
              }}
            >
              <CopyIcon />
              Copy Riot ID
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copyPuuid(player.handle, main.puuid)}>
              <FingerprintIcon />
              Copy PUUID
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copyPlayerLink(player.handle)}>
              <LinkIcon />
              Copy Link
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
