import { useRef, useState } from "react";
import { CheckCircle2Icon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { RegionLabel } from "@/components/RegionLogo";
import { REGIONS } from "@/lib/players";

// "Suggest a pro" without leaving the site: the Worker files it as a GitHub issue for the
// maintainers (POST /api/suggest), so nobody needs a GitHub account to help.
const ISSUE_FORM = "https://github.com/araise3/prodex/issues/new?template=add-player.yml";
export const RIOT_ID_RE = /^[^#\n]{3,16}#[^#\s]{3,5}$/;
const PUUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const empty = { handle: "", accounts: "", region: "", team: "", country: "", evidence: "", contact: "", website: "" };

function validate(f) {
  const errors = {};
  if (!f.handle.trim()) errors.handle = "Enter the pro's name.";
  const lines = f.accounts.split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) errors.accounts = "Enter at least one Riot ID.";
  else if (lines.length > 5) errors.accounts = "Enter up to five accounts.";
  else if (lines.some((l) => !RIOT_ID_RE.test(l) && !PUUID_RE.test(l))) errors.accounts = "Write each as Name#TAG, one per line.";
  if (!f.region) errors.region = "Choose a region, or Not sure.";
  if (f.evidence.trim().length < 15) errors.evidence = "Add a little more, such as a link or where you saw it.";
  return errors;
}

function Field({ id, label, optional, hint, error, wide, children }) {
  return (
    // Labels, hints and field text share one left edge: 12px in, past the field's rounded corner.
    <div className={cn("grid content-start gap-1.5", wide && "sm:col-span-2")}>
      <div className="flex items-baseline justify-between gap-2 px-3">
        <Label htmlFor={id}>{label}</Label>
        {optional && <span className="text-xs text-muted-foreground">Optional</span>}
      </div>
      {children}
      {error ? <p id={`${id}-error`} className="px-3 text-xs text-destructive">{error}</p> : hint && <p className="px-3 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SuggestDialog({ children, initialHandle = "" }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [state, setState] = useState("idle"); // idle | sending | sent | failed
  const [failure, setFailure] = useState("");
  const [issue, setIssue] = useState(null);
  const openedAt = useRef(0);

  const onOpenChange = (next) => {
    setOpen(next);
    if (next) {
      openedAt.current = Date.now();
      if (state === "sent" || state === "failed") { setState("idle"); setForm({ ...empty, handle: initialHandle }); setErrors({}); }
      else if (!form.handle && initialHandle) setForm((f) => ({ ...f, handle: initialHandle }));
    }
  };
  const set = (key) => (e) => {
    const value = typeof e === "string" ? e : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  async function submit(e) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    const first = Object.keys(empty).find((key) => found[key]);
    if (first) { document.getElementById("s-" + first)?.focus(); return; }
    setState("sending");
    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, elapsedMs: Date.now() - openedAt.current }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) { setIssue(body.issue || null); setState("sent"); return; }
      setFailure(
        res.status === 429 ? "That's the limit for now. Try again later."
        : res.status === 400 && body.error ? body.error
        : "Unable to send the suggestion.",
      );
      setState("failed");
    } catch {
      setFailure("Unable to send the suggestion. Check your internet connection, then try again.");
      setState("failed");
    }
  }

  const sending = state === "sending";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem-env(safe-area-inset-top))] overflow-y-auto sm:max-w-lg sm:p-6"
        showCloseButton={false}
        // on a phone, focusing the first field would throw the keyboard over the form before it's read
        onOpenAutoFocus={(e) => { if (matchMedia("(pointer: coarse)").matches) e.preventDefault(); }}
      >
        {state === "sent" ? (
          <div className="grid justify-items-center gap-3 py-6 text-center">
            <CheckCircle2Icon className="size-10 text-[rgb(0_137_50)] dark:text-[rgb(48_209_88)]" />
            <DialogHeader className="items-center">
              <DialogTitle>Suggestion Sent</DialogTitle>
              <DialogDescription className="text-pretty">
                The account is checked before {form.handle.trim() || "the pro"} goes on the list. That usually takes a few days.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {issue?.url && (
                <Button variant="secondary" asChild><a href={issue.url} target="_blank" rel="noopener">Follow on GitHub</a></Button>
              )}
              <Button onClick={() => setOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="@container grid grid-cols-1 gap-6">
            {/* phones: Cancel and Send in a bar at the top, above the keyboard; wider windows have them at the bottom.
                With large text the title moves below the bar, so both buttons stay on screen. */}
            <div className="material sticky -top-4 z-10 -mx-4 -mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3 sm:hidden @max-[18.5rem]:grid-cols-2 @max-[11rem]:gap-1 @max-[11rem]:[&>button]:px-2">
              <DialogClose asChild><Button variant="secondary" className="justify-self-start">Cancel</Button></DialogClose>
              <span aria-hidden="true" className="text-base font-semibold @max-[18.5rem]:hidden">Suggest a Pro</span>
              <Button type="submit" disabled={sending} className="justify-self-end">{sending ? <><Loader2Icon className="animate-spin" /><span className="sr-only">Sending…</span></> : "Send"}</Button>
            </div>
            <DialogHeader className="max-sm:-mt-3 max-sm:px-3">
              <DialogTitle className="max-sm:sr-only @max-[18.5rem]:not-sr-only">Suggest a Pro</DialogTitle>
              <DialogDescription className="text-pretty">
                Know a pro's account that's missing? Every suggestion is checked before it goes on the list.
              </DialogDescription>
            </DialogHeader>

            {/* one grid, so every row has the same gap and paired fields line up; only full-width rows carry a hint */}
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Field id="s-handle" label="Pro" error={errors.handle}>
                <Input id="s-handle" value={form.handle} onChange={set("handle")} placeholder="aspas" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" maxLength={40} aria-invalid={!!errors.handle} aria-describedby={errors.handle ? "s-handle-error" : undefined} />
              </Field>
              <Field id="s-region" label="Region" error={errors.region}>
                <Select value={form.region} onValueChange={set("region")}>
                  <SelectTrigger id="s-region" className="w-full rounded-lg bg-input pl-3 hover:bg-accent" aria-invalid={!!errors.region} aria-describedby={errors.region ? "s-region-error" : undefined}><SelectValue placeholder="Choose" /></SelectTrigger>
                  <SelectContent position="popper" align="start">
                    {[...REGIONS, "Not sure"].map((r) => <SelectItem key={r} value={r}><RegionLabel region={r} /></SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>

              <Field id="s-accounts" label="Riot ID" wide hint="Put each account on its own line." error={errors.accounts}>
                <Textarea id="s-accounts" value={form.accounts} onChange={set("accounts")} placeholder="Name#TAG" rows={1} className="min-h-9 resize-none py-1.5 pointer-coarse:min-h-11 pointer-coarse:py-2.5" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!errors.accounts} aria-describedby={errors.accounts ? "s-accounts-error" : undefined} />
              </Field>

              <Field id="s-team" label="Team" optional>
                <Input id="s-team" value={form.team} onChange={set("team")} placeholder="FUT Esports" autoComplete="off" enterKeyHint="next" maxLength={60} />
              </Field>
              <Field id="s-country" label="Country" optional>
                <Input id="s-country" value={form.country} onChange={set("country")} placeholder="Brazil" autoComplete="off" enterKeyHint="next" maxLength={40} />
              </Field>

              <Field id="s-evidence" label="How do you know it's theirs?" wide hint="A link helps most: their stream, a post by them or their team, or the account playing with their teammates." error={errors.evidence}>
                <Textarea id="s-evidence" value={form.evidence} onChange={set("evidence")} placeholder="twitch.tv/… shows this account in the top left" rows={3} maxLength={2000} aria-invalid={!!errors.evidence} aria-describedby={errors.evidence ? "s-evidence-error" : undefined} />
              </Field>

              <Field id="s-contact" label="Your Discord or X" optional wide hint="Only used to ask you a question. It's posted with the suggestion.">
                <Input id="s-contact" value={form.contact} onChange={set("contact")} placeholder="@yourname" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" maxLength={60} />
              </Field>

              {/* left empty by people; bots that fill every field get dropped */}
              <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
                <label htmlFor="s-website">Website</label>
                <input id="s-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
              </div>
            </div>

            {state === "failed" && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {failure} You can also <a className="underline" href={ISSUE_FORM} target="_blank" rel="noopener">suggest it on GitHub</a>.
              </p>
            )}

            <DialogFooter className="items-center gap-2">
              <p className="text-xs text-muted-foreground max-sm:text-center sm:mr-auto sm:pl-3">Suggestions are posted publicly on GitHub.</p>
              <DialogClose asChild><Button variant="secondary" className="max-sm:hidden">Cancel</Button></DialogClose>
              <Button type="submit" disabled={sending} className="max-sm:hidden">
                {sending && <Loader2Icon className="animate-spin" />}
                {sending ? "Sending…" : "Send"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
