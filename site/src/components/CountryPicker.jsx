import { useState } from "react";
import { ChevronsUpDownIcon, FlagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Flag } from "@/components/Flag";
import { countryName } from "@/lib/players";
import { useCompact } from "@/lib/use-compact";

// Combobox of the countries in the list, most players first: a popover, or a sheet on phones.
export function CountryPicker({ countries, value, onChange }) {
  const [open, setOpen] = useState(false);
  const compact = useCompact();
  const pick = (code) => { onChange(code); setOpen(false); };

  const trigger = (
    <Button variant="outline" role="combobox" aria-label={`Country: ${value ? countryName(value) : "All Countries"}`} aria-expanded={open} className="w-full justify-between pr-3 pl-3.5 font-normal pointer-coarse:pr-3 pointer-coarse:pl-3.5 sm:w-48">
      <span className="flex min-w-0 items-center gap-2">
        {value ? <Flag code={value} /> : <FlagIcon className="text-muted-foreground" />}
        <span className="truncate">{value ? countryName(value) : "All Countries"}</span>
      </span>
      <ChevronsUpDownIcon className="text-muted-foreground" />
    </Button>
  );
  const list = (
    <Command>
      <CommandInput placeholder="Search Countries" />
      <CommandList className={compact ? "h-[60dvh] max-h-none" : undefined}>
        <CommandEmpty>No Countries Found</CommandEmpty>
        <CommandGroup>
          {/* the item's built-in check shows for data-checked; a second one split the free space and left the counts floating */}
          <CommandItem value="all countries" data-checked={!value} onSelect={() => pick("")}>
            <FlagIcon />
            All Countries
          </CommandItem>
          {countries.map((c) => (
            <CommandItem
              key={c.code}
              value={`${c.name} ${c.code}`}
              data-checked={value === c.code}
              className="[&>svg:last-child]:ml-0"
              onSelect={() => pick(c.code)}
            >
              <Flag code={c.code} />
              <span className="truncate">{c.name}</span>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">{c.count}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );

  if (compact) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        {/* no autofocus: it would put the keyboard over the list */}
        <DialogContent className="gap-3 px-2.5" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogTitle className="flex h-8 items-center justify-center pointer-coarse:h-9">Country</DialogTitle>
          <DialogDescription className="sr-only">Show only pros from one country.</DialogDescription>
          {list}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">{list}</PopoverContent>
    </Popover>
  );
}
