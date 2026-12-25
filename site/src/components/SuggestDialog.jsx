import { useRef, useState } from "react";
import { CheckCircle2Icon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { RegionLabel } from "@/components/RegionLogo";
import { REGIONS } from "@/lib/players";

// "Suggest a pro" without leaving the site: the Worker files it as a GitHub issue for the
// maintainers (POST /api/suggest), so nobody needs a GitHub account to help.
const ISSUE_FORM = "https://github.com/araise3/acchive/issues/new?template=add-player.yml";
export const RIOT_ID_RE = /^[^#\n]{3,16}#[^#\s]{3,5}$/;
const PUUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const empty = { handle: "", accounts: "", region: "", team: "", country: "", evidence: "", contact: "", website: "" };

// in the order they appear, to put the cursor in the first one that needs fixing
const REQUIRED = ["handle", "region", "accounts", "evidence"];

function validate(f) {
  const errors = {};
  if (!f.handle.trim()) errors.handle = "Enter the pro's name.";
  const lines = f.accounts.split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) errors.accounts = "Enter at least one Riot ID.";
  else if (lines.length > 5) errors.accounts = "Five accounts at most per suggestion.";
  else if (lines.some((l) => !RIOT_ID_RE.test(l) && !PUUID_RE.test(l))) errors.accounts = "Write each as Name#TAG, one per line.";
  if (!f.region) errors.region = "Pick a region, or Not sure.";
  if (f.evidence.trim().length < 15) errors.evidence = "Tell us a bit more: a link or where you saw it.";
  return errors;
}

function Field({ id, label, optional, hint, error, wide, children }) {
  return (
    // The fields' 10px corners curve away from the labels above them, so a label flush with the
    // box edge looks too far left: labels and hints sit 3px in, where the corner reads as the edge.
    // 8px of text padding (not 10) keeps the field text close to its label.
    <div className={cn("grid content-start gap-2 *:data-[slot=input]:px-2 *:data-[slot=select-trigger]:pl-2 *:data-[slot=textarea]:px-2", wide && "sm:col-span-2")}>
      <div className="flex items-baseline justify-between gap-2 px-[3px]">
        <Label htmlFor={id}>{label}</Label>
        {optional && <span className="text-xs text-muted-foreground">Optional</span>}
      </div>
      {children}
      {error ? <p id={`${id}-error`} className="motion-enter px-[3px] text-xs text-destructive [--rise:-4px]">{error}</p> : hint && <p id={`${id}-hint`} className="px-[3px] text-xs text-muted-foreground">{hint}</p>}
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
  const prefilled = useRef(""); // the name last filled in from the search

  const onOpenChange = (next) => {
    setOpen(next);
    if (next) {
      openedAt.current = Date.now();
      // a sent form starts over; an unsent one keeps what was typed, also after a failed try
      if (state === "sent") { setForm({ ...empty, handle: initialHandle }); setErrors({}); }
      else if (form.handle === prefilled.current) setForm((f) => ({ ...f, handle: initialHandle }));
      if (state === "sent" || state === "failed") setState("idle");
      prefilled.current = initialHandle;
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
    const first = REQUIRED.find((key) => found[key]);
    if (first) { document.getElementById(`s-${first}`)?.focus(); return; }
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
        res.status === 429 ? "You've sent a few already. Try again in a little while."
        : res.status === 400 && body.error ? body.error
        : "Suggestions aren't working right now.",
      );
      setState("failed");
    } catch {
      setFailure("Couldn't reach the server. Check your connection and try again.");
      setState("failed");
    }
  }

  // Enter in a field marked "next" (what phone keyboards show on the key) goes on instead of sending a half-filled form
  const onKeyDown = (e) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.target.enterKeyHint !== "next") return;
    e.preventDefault();
    document.getElementById({ "s-handle": "s-region", "s-team": "s-country", "s-country": "s-evidence" }[e.target.id])?.focus();
  };
  const describe = (key, hint) => (errors[key] ? `s-${key}-error` : hint ? `s-${key}-hint` : undefined);

  const sending = state === "sending";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg sm:p-6"
        // on a phone, focusing the first field would throw the keyboard over the form before it's read
        onOpenAutoFocus={(e) => { if (matchMedia("(pointer: coarse)").matches) { e.preventDefault(); e.currentTarget.focus(); } }}
      >
        {state === "sent" ? (
          <div className="motion-enter grid justify-items-center gap-3 py-6 text-center">
            <CheckCircle2Icon className="motion-pop size-10 text-emerald-500 [animation-delay:80ms]" />
            <DialogHeader className="items-center">
              <DialogTitle>Thanks, we got it</DialogTitle>
              <DialogDescription className="text-pretty">
                We'll check the account and add {form.handle.trim() || "the pro"} once it holds up. That usually takes a few days.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 flex gap-2">
              {issue?.url && (
                <Button variant="outline" asChild><a href={issue.url} target="_blank" rel="noopener">Follow it on GitHub</a></Button>
              )}
              <Button onClick={() => setOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} onKeyDown={onKeyDown} noValidate className="grid gap-6">
            <DialogHeader>
              <DialogTitle>Suggest a pro</DialogTitle>
              <DialogDescription className="text-pretty">
                Know a pro's account that's missing? Send it here and we'll check it before it goes on the list.
              </DialogDescription>
            </DialogHeader>

            {/* one grid, so every row has the same gap and paired fields line up; only full-width rows carry a hint */}
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Field id="s-handle" label="Pro" error={errors.handle}>
                <Input id="s-handle" className="h-9" value={form.handle} onChange={set("handle")} placeholder="aspas" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" maxLength={40} aria-invalid={!!errors.handle} aria-describedby={describe("handle")} />
              </Field>
              <Field id="s-region" label="Region" error={errors.region}>
                <Select value={form.region} onValueChange={set("region")}>
                  <SelectTrigger id="s-region" className="w-full data-[size=default]:h-9" aria-invalid={!!errors.region} aria-describedby={describe("region")}><SelectValue placeholder="Pick one" /></SelectTrigger>
                  <SelectContent position="popper" align="start">
                    {[...REGIONS, "Not sure"].map((r) => <SelectItem key={r} value={r}><RegionLabel region={r} /></SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>

              <Field id="s-accounts" label="Riot ID" wide hint="Several accounts? Put each on its own line." error={errors.accounts}>
                <Textarea id="s-accounts" value={form.accounts} onChange={set("accounts")} placeholder="Name#TAG" rows={1} className="min-h-9 resize-none py-[7px]" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!errors.accounts} aria-describedby={describe("accounts", true)} />
              </Field>

              <Field id="s-team" label="Team" optional>
                <Input id="s-team" className="h-9" value={form.team} onChange={set("team")} placeholder="FUT Esports" autoComplete="off" enterKeyHint="next" maxLength={60} />
              </Field>
              <Field id="s-country" label="Country" optional>
                <Input id="s-country" className="h-9" value={form.country} onChange={set("country")} placeholder="Brazil" autoComplete="off" enterKeyHint="next" maxLength={40} />
              </Field>

              <Field id="s-evidence" label="How do you know it's theirs?" wide hint="A link helps most: their stream, a post by them or their team, or the account playing with their teammates." error={errors.evidence}>
                <Textarea id="s-evidence" value={form.evidence} onChange={set("evidence")} placeholder="twitch.tv/… shows this account in the top left" rows={3} maxLength={2000} aria-invalid={!!errors.evidence} aria-describedby={describe("evidence", true)} />
              </Field>

              <Field id="s-contact" label="Your Discord or X" optional wide hint="Only so we can ask you a question.">
                <Input id="s-contact" className="h-9" value={form.contact} onChange={set("contact")} placeholder="@yourname" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" maxLength={60} aria-describedby={describe("contact", true)} />
              </Field>

              {/* left empty by people; bots that fill every field get dropped */}
              <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
                <label htmlFor="s-website">Website</label>
                <input id="s-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
              </div>
            </div>

            {state === "failed" && (
              <p role="alert" className="motion-enter rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {failure} You can also <a className="underline" href={ISSUE_FORM} target="_blank" rel="noopener">suggest it on GitHub</a>.
              </p>
            )}

            <DialogFooter className="items-center gap-3 sm:-mx-6 sm:-mb-6 sm:justify-between sm:px-6">
              <p className="text-xs text-muted-foreground max-sm:text-center">Suggestions are posted publicly on GitHub.</p>
              <Button type="submit" disabled={sending} className="max-sm:w-full">
                {sending && <Loader2Icon className="animate-spin" />}
                {sending ? "Sending" : "Send suggestion"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
