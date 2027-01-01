import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Eye,
  Share2,
  Globe,
  Layers,
  Plus,
  Settings2,
  Check,
  Loader2,
  Inbox,
  BarChart3,
  FileQuestion,
} from "lucide-react";
import {
  DEFAULT_SETTINGS,
  type Form,
  type FormContent,
  type FormDetail,
  type Question,
  type QuestionType,
} from "../types/form";
import type { GeneratedForm } from "../types/ai";
import { formApi } from "../services/formApi";
import { useHistoryState, type EditTag } from "../hooks/useHistoryState";
import { useDebounce } from "../hooks/useDebounce";
import { createField, FIELD_DEFS } from "../lib/fieldTypes";
import { resolveAccent } from "../lib/themes";
import { getErrorMessage } from "../lib/errors";
import { cn } from "../lib/utils";
import { FLAGS } from "../lib/flags";
import { Logo } from "../components/Logo";
import { Button } from "../components/ui/Button";
import { PageLoader, EmptyState } from "../components/ui/Feedback";
import { Modal } from "../components/ui/Modal";
import { FieldPalette } from "../components/builder/FieldPalette";
import { SortableField } from "../components/builder/SortableField";
import { SettingsPanel } from "../components/builder/SettingsPanel";
import { ShareModal } from "../components/builder/ShareModal";
import { AiPromptModal } from "../components/builder/AiPromptModal";
import { isPaletteDrag } from "../components/builder/dragData";
import { FormView } from "../components/public/FormView";

type SaveState = "saved" | "saving" | "dirty";

/**
 * A form that exists only in the browser. `/builder/new` starts here and stays
 * here until the first edit, so opening the builder and leaving writes nothing.
 * An empty `id` is what "not created yet" looks like to the rest of the page.
 */
const blankDraft = (): FormDetail => ({
  id: "",
  title: "Untitled form",
  description: "",
  status: "draft",
  slug: "",
  isFavorite: false,
  isArchived: false,
  responseCount: 0,
  views: 0,
  updatedAt: new Date().toISOString(),
  theme: "modern",
  settings: DEFAULT_SETTINGS,
  questions: [],
});

/** What the DragOverlay is currently following. */
type ActiveDrag =
  | { fromPalette: true; type: QuestionType }
  | { fromPalette: false; field: Question };

export default function Builder() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    state: form,
    set: setForm,
    replace: replaceForm,
    reset,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistoryState<FormDetail | null>(null);

  const [loading, setLoading] = useState(true);
  // Stands in for whichever side rail is hidden at the current width: the
  // palette below lg, the settings panel below xl.
  const [tab, setTab] = useState<"build" | "fields" | "design">("build");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [preview, setPreview] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  // Read once at mount: /builder/new?ai=1 replaces the URL with /builder/:id as
  // soon as the blank form exists, and that replace drops the query string.
  const [aiOpen, setAiOpen] = useState(
    () => FLAGS.ai && searchParams.get("ai") === "1",
  );
  const [publishing, setPublishing] = useState(false);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);

  const formIdRef = useRef<string | null>(null);
  // The one in-flight create, shared by any save that starts before it lands.
  const createRef = useRef<Promise<Form> | null>(null);
  // Loading and publishing both replace `form`; without this the autosave
  // effect would immediately write the server's own response back to it.
  const skipSaveRef = useRef(true);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  // ----- Load, or start a local draft when the route is /builder/new -----
  useEffect(() => {
    let active = true;

    async function init() {
      if (!id) return;
      // The first save swaps the URL to the new id, which re-runs this effect.
      // Without this it would refetch and `reset`, throwing away undo history
      // and any keystroke made while the create was in flight.
      if (formIdRef.current === id) return;

      setLoading(true);
      try {
        if (id === "new") {
          // No request: the form is created by the first edit, not by arriving.
          skipSaveRef.current = true;
          reset(blankDraft());
        } else {
          const loaded = await formApi.get(id);
          if (!active) return;
          formIdRef.current = loaded.id;
          // reset makes the loaded form the start of history
          skipSaveRef.current = true;
          reset(loaded);
        }
      } catch (err) {
        if (!active) return;
        toast.error(getErrorMessage(err));
        void navigate("/forms");
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
    // `reset`/`navigate` are stable, and re-running on them would refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /**
   * The first save creates the form, every one after updates it.
   *
   * `??=` on the in-flight promise is what keeps that honest: a create slower
   * than the 800ms debounce would otherwise be started twice by two saves that
   * both still see a null id, and leave two forms behind.
   */
  const persistDraft = useCallback(
    async (payload: FormContent) => {
      const existingId = formIdRef.current;
      if (existingId) {
        await formApi.saveDraft(existingId, payload);
        return;
      }

      const mine = createRef.current === null;
      createRef.current ??= formApi.create(payload);
      const created = await createRef.current;

      formIdRef.current = created.id;
      // The id-bearing buttons read `form.id`, so the state needs it too.
      replaceForm((prev) =>
        prev ? { ...prev, id: created.id, slug: created.slug } : prev,
      );
      // Replace so Back doesn't land on /builder/new and start a second form.
      void navigate(`/builder/${created.id}`, { replace: true });

      // Piggybacked on someone else's create, so this payload is newer than
      // what was sent and still has to be written.
      if (!mine) await formApi.saveDraft(created.id, payload);
    },
    [navigate, replaceForm],
  );

  // ----- Autosave: debounce the whole draft, not each keystroke -----
  const debouncedForm = useDebounce(form, 800);
  useEffect(() => {
    if (!debouncedForm) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }

    const payload: FormContent = {
      title: debouncedForm.title,
      description: debouncedForm.description,
      theme: debouncedForm.theme,
      settings: debouncedForm.settings,
      questions: debouncedForm.questions,
    };

    setSaveState("saving");
    persistDraft(payload)
      .then(() => setSaveState("saved"))
      .catch((err: unknown) => {
        setSaveState("dirty");
        toast.error(getErrorMessage(err));
      });
  }, [debouncedForm, persistDraft]);

  const markDirty = useCallback(() => setSaveState("dirty"), []);

  /**
   * Every content edit goes through here so history and autosave stay in step.
   * The patched keys double as the coalesce tag, so a run of keystrokes in one
   * input is a single undo step while a jump to another input starts a new one.
   */
  const patchForm = useCallback(
    (patch: Partial<FormDetail>) => {
      setForm((prev) => (prev ? { ...prev, ...patch } : prev), {
        key: Object.keys(patch).join(","),
        at: Date.now(),
      });
      markDirty();
    },
    [setForm, markDirty],
  );

  /** Also strips `ai=1`, so a refresh does not reopen the prompt. */
  const closeAi = useCallback(() => {
    setAiOpen(false);
    if (!searchParams.has("ai")) return;

    const next = new URLSearchParams(searchParams);
    next.delete("ai");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  /**
   * Patched rather than replaced, which buys two things for free: the whole
   * generation collapses into one undo step, and it reaches the server through
   * the same autosave as a hand edit instead of needing its own write.
   */
  const applyGenerated = useCallback(
    (draft: GeneratedForm) => {
      patchForm(draft);
      toast.success(`Generated ${draft.questions.length} questions`);
    },
    [patchForm],
  );

  /** `edit` is omitted by structural changes: those are never one step. */
  const patchQuestions = useCallback(
    (update: (questions: Question[]) => Question[], edit?: EditTag) => {
      setForm(
        (prev) =>
          prev ? { ...prev, questions: update(prev.questions) } : prev,
        edit,
      );
      markDirty();
    },
    [setForm, markDirty],
  );

  // ----- Field operations -----
  const addField = useCallback(
    (type: QuestionType, index?: number) => {
      const field = createField(type);
      patchQuestions((questions) => {
        const next = [...questions];
        next.splice(index ?? next.length, 0, field);
        return next;
      });
      setSelectedId(field.id);
      setExpandedId(field.id);
    },
    [patchQuestions],
  );

  const updateField = useCallback(
    (updated: Question) => {
      patchQuestions(
        (questions) =>
          questions.map((q) => (q.id === updated.id ? updated : q)),
        { key: `field:${updated.id}`, at: Date.now() },
      );
    },
    [patchQuestions],
  );

  const duplicateField = useCallback(
    (fieldId: string) => {
      patchQuestions((questions) => {
        const index = questions.findIndex((q) => q.id === fieldId);
        if (index === -1) return questions;

        // A fresh field supplies the new id; the original supplies everything
        // else, options included — hence the deep clone.
        const source = questions[index];
        const copy: Question = {
          ...structuredClone(source),
          id: createField(source.type).id,
        };
        const next = [...questions];
        next.splice(index + 1, 0, copy);
        return next;
      });
    },
    [patchQuestions],
  );

  const deleteField = useCallback(
    (fieldId: string) => {
      patchQuestions((questions) => questions.filter((q) => q.id !== fieldId));
      setExpandedId((prev) => (prev === fieldId ? null : prev));
      setSelectedId((prev) => (prev === fieldId ? null : prev));
    },
    [patchQuestions],
  );

  // ----- Drag & drop: palette inserts, canvas reorders -----
  const handleDragStart = ({ active }: DragStartEvent) => {
    const data: unknown = active.data.current;
    if (isPaletteDrag(data)) {
      setActiveDrag({ fromPalette: true, type: data.type });
      return;
    }
    const field = form?.questions.find((q) => q.id === active.id);
    setActiveDrag(field ? { fromPalette: false, field } : null);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveDrag(null);
    if (!over || !form) return;

    const data: unknown = active.data.current;
    if (isPaletteDrag(data)) {
      const overIndex =
        over.id === "canvas"
          ? form.questions.length
          : form.questions.findIndex((q) => q.id === over.id);
      addField(data.type, overIndex === -1 ? form.questions.length : overIndex);
      return;
    }

    // Reordering an existing field: if it was dropped on itself, nothing happens. Otherwise the code finds both positions and moves the field. This goes through patchQuestions, so reordering is undoable.
    if (active.id === over.id) return;
    patchQuestions((questions) => {
      const from = questions.findIndex((q) => q.id === active.id);
      const to = questions.findIndex((q) => q.id === over.id);
      if (from === -1 || to === -1) return questions;
      return arrayMove(questions, from, to);
    });
  };

  // Guarded: a no-op undo must not mark the form dirty, or the indicator would
  // sit on "Unsaved" with nothing left to change and so nothing to save.
  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    undo();
    markDirty();
  }, [canUndo, undo, markDirty]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    redo();
    markDirty();
  }, [canRedo, redo, markDirty]);

  // ----- Keyboard shortcuts -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      } else if (key === "p") {
        e.preventDefault();
        setPreview(true);
      }
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [handleUndo, handleRedo]);

  const togglePublish = async () => {
    if (!form || !formIdRef.current) return;
    setPublishing(true);
    try {
      const updated = await formApi.publish(
        formIdRef.current,
        form.status !== "published",
      );
      // `replace`, not `set`: the server owns status and slug, so a Ctrl+Z
      // afterwards would flip the button back while the form stayed live.
      // No save-skip here on purpose: `saveDraft` never sends status or slug,
      // so letting the autosave run flushes any edit made just before publish.
      replaceForm((prev) =>
        prev ? { ...prev, status: updated.status, slug: updated.slug } : prev,
      );
      const live = updated.status === "published";
      toast.success(live ? "Form published 🚀" : "Form unpublished");
      if (live) setShareOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPublishing(false);
    }
  };

  if (loading || !form)
    return <PageLoader label="Loading builder…" fullScreen />;

  const published = form.status === "published";
  // Nothing addressed by id works until the first save has minted one.
  const created = form.id !== "";
  const accent = resolveAccent(form.theme, form.settings.primaryColor);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-app">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-default bg-surface px-3 lg:px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => void navigate("/forms")}
          aria-label="Back to my forms"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <Logo showText={false} size={30} />

        <input
          value={form.title}
          aria-label="Form title"
          onChange={(e) => patchForm({ title: e.target.value })}
          className="min-w-0 max-w-xs flex-1 truncate rounded-lg bg-transparent px-2 py-1 text-sm font-semibold text-fg outline-none hover:bg-surface-2 focus:bg-surface-2"
        />

        <SaveIndicator state={saveState} />

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            disabled={!canUndo}
            onClick={handleUndo}
            aria-label="Undo"
            title="Undo (⌘Z)"
          >
            <Undo2 className="h-4.5 w-4.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={!canRedo}
            onClick={handleRedo}
            aria-label="Redo"
            title="Redo (⌘⇧Z)"
          >
            <Redo2 className="h-4.5 w-4.5" />
          </Button>

          <div className="mx-1 hidden h-6 w-px bg-(--border) sm:block" />

          <Button
            variant="ghost"
            size="icon"
            disabled={!created}
            onClick={() => void navigate(`/forms/${form.id}/responses`)}
            aria-label="Responses"
            title="Responses"
          >
            <Inbox className="h-4.5 w-4.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={!created}
            onClick={() => void navigate(`/forms/${form.id}/analytics`)}
            aria-label="Analytics"
            title="Analytics"
          >
            <BarChart3 className="h-4.5 w-4.5" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPreview(true)}
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">Preview</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShareOpen(true)}
            disabled={!published}
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden sm:inline">Share</span>
          </Button>
          <Button
            size="sm"
            variant={published ? "outline" : "primary"}
            loading={publishing}
            disabled={!created}
            title={created ? undefined : "Add something first"}
            onClick={() => void togglePublish()}
          >
            <Globe className="h-4 w-4" />
            {published ? "Unpublish" : "Publish"}
          </Button>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveDrag(null)} // Pressing Escape mid-drag runs onDragCancel
      >
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-64 shrink-0 overflow-y-auto scrollbar-thin border-r border-default bg-surface p-4 lg:block">
            <p className="mb-3 text-sm font-semibold text-fg">Add fields</p>
            <FieldPalette onAdd={(type) => addField(type)} />
          </aside>

          <main className="min-w-0 flex-1 overflow-y-auto scrollbar-thin">
            <div className="mx-auto max-w-2xl px-4 py-8">
              {/* Each tab covers a rail that isn't on screen at this width. */}
              <div className="mb-4 flex gap-1 rounded-xl bg-surface-2 p-1 xl:hidden">
                <TabButton
                  active={tab === "build"}
                  onClick={() => setTab("build")}
                  icon={Layers}
                >
                  Build
                </TabButton>
                <TabButton
                  active={tab === "fields"}
                  onClick={() => setTab("fields")}
                  icon={Plus}
                  className="lg:hidden"
                >
                  Fields
                </TabButton>
                <TabButton
                  active={tab === "design"}
                  onClick={() => setTab("design")}
                  icon={Settings2}
                >
                  Design
                </TabButton>
              </div>

              {/* The canvas also stands in for a tab whose rail is visible. */}
              <div
                className={cn(
                  tab === "fields" && "hidden lg:block",
                  tab === "design" && "hidden xl:block",
                )}
              >
                <div className="mb-5 rounded-2xl border border-default bg-surface p-5">
                  <input
                    value={form.title}
                    placeholder="Form title"
                    aria-label="Form title"
                    onChange={(e) => patchForm({ title: e.target.value })}
                    className="w-full bg-transparent text-2xl font-bold tracking-tight text-fg outline-none placeholder:text-muted"
                  />
                  <input
                    value={form.description ?? ""}
                    placeholder="Add a description (optional)"
                    aria-label="Form description"
                    onChange={(e) => patchForm({ description: e.target.value })}
                    className="mt-1.5 w-full bg-transparent text-sm text-muted outline-none"
                  />
                </div>

                <CanvasDropArea hasFields={form.questions.length > 0}>
                  <SortableContext
                    items={form.questions.map((q) => q.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-3">
                      {form.questions.map((q) => (
                        <SortableField
                          key={q.id}
                          field={q}
                          expanded={expandedId === q.id}
                          selected={selectedId === q.id}
                          accent={accent}
                          onToggle={() =>
                            setExpandedId(expandedId === q.id ? null : q.id)
                          }
                          onSelect={() => setSelectedId(q.id)}
                          onChange={updateField}
                          onDuplicate={() => duplicateField(q.id)}
                          onDelete={() => deleteField(q.id)}
                        />
                      ))}
                    </div>
                  </SortableContext>

                  {form.questions.length === 0 && (
                    <EmptyState
                      icon={FileQuestion}
                      title="Your form is empty"
                      description="Add fields from the palette, or drag them onto the canvas."
                      action={
                        <Button onClick={() => addField("short_text")}>
                          Add a field
                        </Button>
                      }
                    />
                  )}
                </CanvasDropArea>
              </div>

              {tab === "fields" && (
                <div className="lg:hidden">
                  <FieldPalette
                    onAdd={(type) => {
                      addField(type);
                      // Jump back so the new field is visible where it landed.
                      setTab("build");
                    }}
                  />
                </div>
              )}

              {tab === "design" && (
                <div className="xl:hidden">
                  <SettingsPanel form={form} onChange={patchForm} />
                </div>
              )}
            </div>
          </main>

          <aside className="hidden w-80 shrink-0 overflow-y-auto scrollbar-thin border-l border-default bg-surface p-5 xl:block">
            <SettingsPanel form={form} onChange={patchForm} />
          </aside>
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "ease" }}>
          {activeDrag && <DragPreview drag={activeDrag} />}
        </DragOverlay>
      </DndContext>

      <Modal
        open={preview}
        onClose={() => setPreview(false)}
        size="xl"
        title="Preview"
      >
        <div className="-mx-5 -mb-5 max-h-[75vh] overflow-y-auto rounded-b-2xl">
          <FormView form={form} preview />
        </div>
      </Modal>

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        form={form}
      />

      {FLAGS.ai && (
        <AiPromptModal
          open={aiOpen}
          onClose={closeAi}
          onGenerated={applyGenerated}
        />
      )}
    </div>
  );
}

/** Floating card under the cursor while dragging, for both drag sources. */
function DragPreview({ drag }: Readonly<{ drag: ActiveDrag }>) {
  const type = drag.fromPalette ? drag.type : drag.field.type;
  const def = FIELD_DEFS[type];
  const label = drag.fromPalette ? def.label : drag.field.label;

  return (
    <div className="flex w-64 cursor-grabbing items-center gap-2.5 rounded-xl border border-brand-300 bg-surface px-3 py-2.5 shadow-pop ring-2 ring-brand-500/15">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
        <def.icon className="h-4 w-4" strokeWidth={1.8} />
      </span>
      <span className="flex-1 truncate text-sm font-semibold text-fg">
        {label}
      </span>
      {drag.fromPalette && (
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
          New
        </span>
      )}
    </div>
  );
}

/** Catches drops that land on empty space rather than on a field. */
function CanvasDropArea({
  hasFields,
  children,
}: Readonly<{ hasFields: boolean; children: React.ReactNode }>) {
  const { setNodeRef, isOver } = useDroppable({ id: "canvas" });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-2xl transition-colors",
        isOver && "ring-2 ring-brand-400 ring-offset-4 ring-offset-app",
        !hasFields && "border-2 border-dashed border-default p-2",
      )}
    >
      {children}
    </div>
  );
}

type TabButtonProps = {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  className?: string;
};

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
  className,
}: Readonly<TabButtonProps>) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition",
        active ? "bg-surface text-fg shadow-soft" : "text-muted",
        className,
      )}
    >
      <Icon className="h-4 w-4" /> {children}
    </button>
  );
}

const SAVE_META = {
  saved: { icon: Check, text: "Saved", cls: "text-emerald-600", spin: false },
  saving: { icon: Loader2, text: "Saving…", cls: "text-muted", spin: true },
  dirty: { icon: Loader2, text: "Unsaved", cls: "text-amber-600", spin: false },
} as const;

function SaveIndicator({ state }: Readonly<{ state: SaveState }>) {
  const { icon: Icon, text, cls, spin } = SAVE_META[state];

  return (
    <span
      className={cn(
        "hidden items-center gap-1.5 text-xs font-medium sm:flex",
        cls,
      )}
    >
      <Icon className={cn("h-3.5 w-3.5", spin && "animate-spin")} /> {text}
    </span>
  );
}
