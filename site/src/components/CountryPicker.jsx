import { useState } from "react";
import { ChevronDownIcon, FlagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Flag } from "@/components/Flag";
import { countryName, fold } from "@/lib/players";

// Names people type that the display name doesn't contain.
const ALIASES = {
  AE: ["UAE", "Emirates"],
  CZ: ["Czech Republic"],
  GB: ["UK", "England", "Scotland", "Wales", "Britain"],
  KR: ["Korea"],
  TR: ["Turkey"],
  US: ["USA", "America"],
};
// Exact name, alias or code first, then the start of a word, then anywhere. cmdk's own fuzzy match put
// Russia above United States for "usa".
function match(value, search, keywords = []) {
  const term = fold(search.trim());
  if (!term) return 1;
  const names = keywords.length ? keywords.map(fold) : [fold(value)];
  if (names.includes(term)) return 1;
  if (names.some((n) => n.startsWith(term))) return 0.8;
  if (names.some((n) => n.includes(" " + term))) return 0.6;
  return names.some((n) => n.includes(term)) ? 0.4 : 0;
}
const itemValue = (code) => `${countryName(code)} ${code}`;

// Combobox of the countries in the list, most players first.
export function CountryPicker({ countries, value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} aria-label={`Country: ${value ? countryName(value) : "All countries"}`} className="motion-press-inside h-9 w-full justify-between font-normal sm:w-48">
          <span className="flex min-w-0 items-center gap-2">
            {value ? <Flag code={value} /> : <FlagIcon className="text-muted-foreground" />}
            <span className="truncate">{value ? countryName(value) : "All countries"}</span>
          </span>
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-64 p-0"
        align="start"
        collisionPadding={12}
        aria-label="Country"
        // on a phone, focusing the search would throw the keyboard over the list
        onOpenAutoFocus={(e) => { if (matchMedia("(pointer: coarse)").matches) { e.preventDefault(); e.currentTarget.focus(); } }}
      >
        {/* opens on the current choice */}
        <Command label="Country" filter={match} defaultValue={value ? itemValue(value) : "all countries"}>
          <CommandInput placeholder="Search country" />
          <CommandList>
            <CommandEmpty>No country found.</CommandEmpty>
            <CommandGroup>
              {/* the item's built-in check shows for data-checked; a second one split the free space and left the counts floating */}
              <CommandItem value="all countries" data-checked={!value} onSelect={() => { onChange(""); setOpen(false); }}>
                <FlagIcon />
                All countries
              </CommandItem>
              {countries.map((c) => (
                <CommandItem
                  key={c.code}
                  value={itemValue(c.code)}
                  keywords={[c.name, c.code, ...(ALIASES[c.code] || [])]}
                  data-checked={value === c.code}
                  className="[&>svg:last-child]:ml-0"
                  onSelect={() => { onChange(c.code); setOpen(false); }}
                >
                  <Flag code={c.code} />
                  <span className="truncate">{c.name}</span>
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">{c.count}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
