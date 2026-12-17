import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Plus, Search, Sparkles, Star, Trash2, Volume2, Filter, ArrowUpDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { wordsQueryOptions, tagsQueryOptions } from "@/lib/queries";
import { createWord, deleteWord, updateWord, type WordRow } from "@/lib/vocab.functions";
import { generateWordDetails } from "@/lib/ai.functions";
import { STATUS_OPTIONS, STATUS_META, findExistingWord } from "@/lib/vocab";
import { speak } from "@/lib/tts";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { WordDetailsDrawer } from "@/components/word-details-drawer";
import { DailyPicksBar } from "@/components/daily-picks-bar";
import type { SatWord } from "@/lib/daily-picks.functions";
import { PracticePickerDialog } from "@/components/practice-picker";
import { validateWord } from "@/lib/validation.functions";
import { OverviewCard } from "@/components/app-sidebar";
import { useIsMobile } from "@/hooks/use-mobile";


export const Route = createFileRoute("/_authenticated/words")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
      { title: "My Words — Contextuary" },
      { name: "description", content: "Your personal SAT vocabulary library with Vietnamese meanings and contextual examples." },
      { property: "og:title", content: "My Words — Contextuary" },
      { property: "og:description", content: "Your personal SAT vocabulary library." },
    ],
  }),
  // /words?add=ubiquitous opens the Add Word dialog prefilled (used by landing-page CTAs).
  validateSearch: (search: Record<string, unknown>): { add?: string } =>
    typeof search.add === "string" && search.add.trim() ? { add: search.add.slice(0, 60) } : {},
  component: WordsPage,
});

function WordsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: words = [] } = useQuery(wordsQueryOptions());
  const { data: tags = [] } = useQuery(tagsQueryOptions());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "az" | "za">("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewSat, setPreviewSat] = useState<SatWord | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ id: string; word: string } | null>(null);
  const [pending, setPending] = useState<
    { word: string; state: "translating" | "saving" | "error"; partOfSpeech?: string | null }[]
  >([]);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const isMobile = useIsMobile();
  const { add: addFromLink } = Route.useSearch();

  const create = useServerFn(createWord);
  const del = useServerFn(deleteWord);
  const upd = useServerFn(updateWord);
  const generate = useServerFn(generateWordDetails);
  const validate = useServerFn(validateWord);

  useEffect(() => {
    if (!addFromLink) return;
    setNewWord(addFromLink.trim().toLowerCase());
    setAddOpen(true);
    navigate({ to: "/words", search: {}, replace: true });
  }, [addFromLink, navigate]);

  const filtered = words
    .filter((w) => {
      if (search && !w.word.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter !== "all" && w.status !== statusFilter) return false;
      if (tagFilter !== "all" && w.tag_id !== tagFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "az") return a.word.localeCompare(b.word);
      if (sortBy === "za") return b.word.localeCompare(a.word);
      if (sortBy === "oldest") return a.created_at.localeCompare(b.created_at);
      return b.created_at.localeCompare(a.created_at);
    });

  const selected = selectedId ? words.find((w) => w.id === selectedId) ?? null : null;

  const updateMut = useMutation({
    mutationFn: (v: { id: string; patch: Partial<WordRow> }) => upd({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["words"] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["words"] });
      setSelectedId(null);
      toast.success("Word removed");
    },
  });

  async function handleAdd(overrideWord?: string) {
    const w = (overrideWord ?? newWord).trim().toLowerCase();
    if (!w) return;
    setSuggestion(null);
    setValidationError(null);
    const existing = findExistingWord(words, w);
    if (existing) {
      setDuplicate(existing);
      return;
    }
    setDuplicate(null);
    if (pending.some((p) => p.word === w && p.state !== "error")) {
      setValidationError(`"${w}" is already being added.`);
      return;
    }
    setBusy(true);
    // Run spelling check and translation in parallel.
    const detailsPromise = generate({ data: { word: w } });
    detailsPromise.catch(() => {});
    let partOfSpeech: string | null = null;
    try {
      const v = await validate({ data: { word: w } });
      if (!v.ok) {
        setValidationError(v.message);
        if (v.reason === "misspelled" && v.suggestion) setSuggestion(v.suggestion);
        setBusy(false);
        return;
      }
      partOfSpeech = v.partOfSpeech ?? null;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Validation failed");
      setBusy(false);
      return;
    }
    // Validated: close dialog right away, keep translating in the background.
    setBusy(false);
    setAddOpen(false);
    setNewWord("");
    void finishAdd(w, partOfSpeech, detailsPromise);
  }

  async function finishAdd(
    w: string,
    partOfSpeech: string | null,
    detailsPromise: ReturnType<typeof generate>,
  ) {
    setPending((p) => [...p.filter((x) => x.word !== w), { word: w, state: "translating" }]);
    try {
      const details = await detailsPromise;
      setPending((p) => p.map((x) => (x.word === w ? { ...x, state: "saving" } : x)));
      const tag = tags.find((t) => t.name.toLowerCase() === details.suggested_tag.toLowerCase());
      const inserted = await create({
        data: {
          word: w,
          ipa: details.ipa,
          vietnamese_meaning: details.vietnamese_meaning,
          nuance_note: details.nuance_note,
          examples: details.examples,
          collocations: details.collocations,
          synonyms: details.synonyms,
          antonyms: details.antonyms,
          memory_hint: details.memory_hint,
          part_of_speech: partOfSpeech,
          tag_id: tag?.id ?? null,
          status: "new",
        },
      });
      await qc.invalidateQueries({ queryKey: ["words"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      setPending((p) => p.filter((x) => x.word !== w));
      toast.success(`Added "${w}"`, {
        action: inserted?.id ? { label: "Open", onClick: () => setSelectedId(inserted.id) } : undefined,
      });
    } catch (err) {
      setPending((p) => p.map((x) => (x.word === w ? { ...x, state: "error", partOfSpeech } : x)));
      toast.error(err instanceof Error ? err.message : "Failed to generate word");
    }
  }

  function retryPending(w: string, partOfSpeech: string | null) {
    const pr = generate({ data: { word: w } });
    pr.catch(() => {});
    void finishAdd(w, partOfSpeech, pr);
  }

  return (
    <div className="px-4 py-5 sm:p-6 lg:p-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">My Words</h1>
          <p className="text-sm text-muted-foreground">
            {words.length} words · Understand them in context.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => setPracticeOpen(true)}>
            <Sparkles className="mr-2 h-4 w-4" /> Practice
          </Button>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto">
                <Plus className="mr-2 h-4 w-4" /> Add Word
              </Button>
            </DialogTrigger>
            <DialogContent
              className={
                isMobile
                  ? "flex h-[100dvh] max-h-[100dvh] max-w-none translate-x-0 translate-y-0 left-0 top-0 grid-rows-[auto_1fr_auto] rounded-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)]"
                  : undefined
              }
            >
              <DialogHeader>
                <DialogTitle>Add a new word</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 overflow-y-auto">
                <Input
                  placeholder="e.g. ubiquitous"
                  value={newWord}
                  onChange={(e) => { setNewWord(e.target.value); setDuplicate(null); }}
                  onKeyDown={(e) => e.key === "Enter" && !busy && handleAdd()}
                  autoFocus
                />
                {duplicate && (
                  <div role="alert" className="rounded-lg border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 p-3 text-sm text-amber-900 dark:text-amber-200">
                    You've already added "{duplicate.word}".
                    <Button size="sm" variant="outline" className="mt-2 w-full sm:ml-2 sm:mt-0 sm:w-auto" onClick={() => { setSelectedId(duplicate.id); setDuplicate(null); setAddOpen(false); setNewWord(""); }}>
                      Open it
                    </Button>
                  </div>
                )}
                {validationError && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 p-3 text-sm text-amber-900 dark:text-amber-200">
                    {validationError}
                    {suggestion && (
                      <Button size="sm" variant="outline" className="mt-2 w-full sm:ml-2 sm:mt-0 sm:w-auto" onClick={() => { setNewWord(suggestion); handleAdd(suggestion); }}>
                        Use "{suggestion}"
                      </Button>
                    )}
                  </div>
                )}
                <p className="text-sm text-muted-foreground sm:text-xs">
                  Contextuary will validate and generate IPA, meaning, examples and more.
                </p>
              </div>
              <DialogFooter className="mt-auto gap-2 sm:mt-0">
                <Button variant="ghost" className="w-full sm:w-auto" onClick={() => setAddOpen(false)} disabled={busy}>Cancel</Button>
                <Button className="w-full sm:w-auto" onClick={() => handleAdd()} disabled={busy || !newWord.trim()}>
                  {busy ? "Working…" : "Validate & Add"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {pending.length > 0 && (
        <div className="mb-4 space-y-2">
          {pending.map((p) => (
            <div
              key={p.word}
              className={
                "flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm shadow-sm " +
                (p.state === "error" ? "border-destructive/40" : "animate-pulse")
              }
            >
              <div className="flex min-w-0 items-center gap-3">
                {p.state === "error" ? null : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />}
                <span className="font-semibold">{p.word}</span>
                <span className="text-muted-foreground">
                  {p.state === "translating" && "Translating…"}
                  {p.state === "saving" && "Saving…"}
                  {p.state === "error" && "Couldn't translate"}
                </span>
              </div>
              {p.state === "error" && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => retryPending(p.word, p.partOfSpeech ?? null)}>
                    Retry
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPending((x) => x.filter((y) => y.word !== p.word))}>
                    Dismiss
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <OverviewCard className="mb-4 lg:hidden" />

      <DailyPicksBar onPreview={setPreviewSat} />

      <div className="mb-4 rounded-2xl bg-card p-4 shadow-sm">

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search words…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-11 w-full sm:h-9 sm:w-[160px]">
                <Filter className="mr-2 h-4 w-4 shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={tagFilter} onValueChange={setTagFilter}>
              <SelectTrigger className="h-11 w-full sm:h-9 sm:w-[160px]">
                <SelectValue placeholder="All tags" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tags</SelectItem>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger className="h-11 w-full sm:h-9 sm:w-[180px]">
                <ArrowUpDown className="mr-2 h-4 w-4 shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Date added (newest)</SelectItem>
                <SelectItem value="oldest">Date added (oldest)</SelectItem>
                <SelectItem value="az">Alphabetical (A→Z)</SelectItem>
                <SelectItem value="za">Alphabetical (Z→A)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Mobile: stacked cards */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 && (
          <div className="rounded-2xl bg-card py-12 text-center text-sm text-muted-foreground shadow-sm">
            {words.length === 0 ? "No words yet — add your first one!" : "No matching words."}
          </div>
        )}
        {filtered.map((w) => {
          const tag = tags.find((t) => t.id === w.tag_id);
          const meta = STATUS_META[w.status];
          return (
            <div
              key={w.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(w.id)}
              onKeyDown={(e) => e.key === "Enter" && setSelectedId(w.id)}
              className="rounded-2xl bg-card p-4 shadow-sm transition active:scale-[0.99]"
            >
              <div className="flex items-baseline gap-2">
                {w.is_favorite && <Star className="h-4 w-4 shrink-0 fill-primary text-primary" />}
                <span className="text-lg font-semibold">{w.word}</span>
                {w.ipa && <span className="truncate text-sm text-muted-foreground">{w.ipa}</span>}
              </div>
              <p className="mt-1 text-base leading-relaxed text-muted-foreground">
                {w.vietnamese_meaning}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium"
                  style={{ backgroundColor: meta.bg, color: meta.fg }}
                >
                  {meta.label}
                </span>
                {tag && (
                  <Badge
                    variant="secondary"
                    style={{ backgroundColor: `${tag.color}22`, color: tag.color, borderColor: `${tag.color}55` }}
                    className="border"
                  >
                    {tag.name}
                  </Badge>
                )}
              </div>
              <div className="mt-3 flex items-center gap-1 border-t border-border/60 pt-2" onClick={(e) => e.stopPropagation()}>
                <Button size="icon" variant="ghost" aria-label={`Listen to ${w.word}`} onClick={() => speak(w.word).catch(() => toast.error("TTS failed"))}>
                  <Volume2 className="h-5 w-5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Toggle favorite"
                  onClick={() => updateMut.mutate({ id: w.id, patch: { is_favorite: !w.is_favorite } })}
                >
                  <Star className={w.is_favorite ? "h-5 w-5 fill-primary text-primary" : "h-5 w-5"} />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Delete word"
                  className="ml-auto"
                  onClick={() => { if (confirm(`Delete "${w.word}"?`)) deleteMut.mutate(w.id); }}
                >
                  <Trash2 className="h-5 w-5 text-destructive" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop / tablet: table */}
      <div className="hidden rounded-2xl bg-card shadow-sm md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[220px]">Word</TableHead>
              <TableHead>Meaning</TableHead>
              <TableHead className="w-[140px]">Tag</TableHead>
              <TableHead className="w-[140px]">Status</TableHead>
              <TableHead className="w-[100px] text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                  {words.length === 0 ? "No words yet — add your first one!" : "No matching words."}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((w) => {
              const tag = tags.find((t) => t.id === w.tag_id);
              const meta = STATUS_META[w.status];
              return (
                <TableRow
                  key={w.id}
                  className="cursor-pointer"
                  onClick={() => setSelectedId(w.id)}
                >
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {w.is_favorite && <Star className="h-3 w-3 fill-primary text-primary" />}
                      <span className="font-semibold">{w.word}</span>
                      {w.ipa && <span className="text-xs text-muted-foreground">{w.ipa}</span>}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[420px] truncate text-sm text-muted-foreground">
                    {w.vietnamese_meaning}
                  </TableCell>
                  <TableCell>
                    {tag && (
                      <Badge
                        variant="secondary"
                        style={{ backgroundColor: `${tag.color}22`, color: tag.color, borderColor: `${tag.color}55` }}
                        className="border"
                      >
                        {tag.name}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <span
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
                      style={{ backgroundColor: meta.bg, color: meta.fg }}
                    >
                      {meta.label}
                    </span>
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Button size="icon" variant="ghost" onClick={() => speak(w.word).catch(() => toast.error("TTS failed"))}>
                      <Volume2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        updateMut.mutate({ id: w.id, patch: { is_favorite: !w.is_favorite } })
                      }
                    >
                      <Star className={w.is_favorite ? "h-4 w-4 fill-primary text-primary" : "h-4 w-4"} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Delete "${w.word}"?`)) deleteMut.mutate(w.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>


      <WordDetailsDrawer
        word={selected}
        tags={tags}
        open={!!selected}
        onOpenChange={(o) => !o && setSelectedId(null)}
        onUpdate={(patch) => selected && updateMut.mutate({ id: selected.id, patch })}
        onDelete={() => selected && deleteMut.mutate(selected.id)}
      />

      <SatPreviewSheet
        word={previewSat}
        onOpenChange={(o) => !o && setPreviewSat(null)}
      />

      <PracticePickerDialog open={practiceOpen} onOpenChange={setPracticeOpen} />
    </div>
  );
}



function SatPreviewSheet({
  word,
  onOpenChange,
}: {
  word: SatWord | null;
  onOpenChange: (o: boolean) => void;
}) {
  const isMobile = useIsMobile();
  if (!word) return null;
  return (
    <Sheet open={!!word} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={
          isMobile
            ? "h-[92dvh] w-full overflow-y-auto rounded-t-3xl px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-6 [&>button]:h-11 [&>button]:w-11 [&>button]:top-3 [&>button]:right-3 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:bg-muted"
            : "w-full overflow-y-auto sm:max-w-lg"
        }
      >
        <SheetHeader>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pr-12">
            <SheetTitle className="text-3xl font-bold">{word.word}</SheetTitle>

            {word.pronunciation && (
              <span className="text-sm text-muted-foreground">{word.pronunciation}</span>
            )}
          </div>
          {word.vietnamese_meaning && (
            <SheetDescription className="text-base font-medium text-foreground">
              {word.vietnamese_meaning}
            </SheetDescription>
          )}
        </SheetHeader>
        <div className="mt-4 space-y-4 text-sm">
          <div className="rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary inline-block">
            #{word.frequency_rank} in the SAT bank
          </div>
          {word.example_sentence && (
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Example
              </div>
              <p className="rounded-lg bg-muted/40 p-3">{word.example_sentence}</p>
            </div>
          )}
          {word.memory_hint && (
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Memory hint
              </div>
              <p className="rounded-lg border border-dashed p-3 italic text-muted-foreground">
                {word.memory_hint}
              </p>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Tap the + on the chip to add this word to your library.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

