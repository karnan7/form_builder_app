/**
 * Throwaway stand-in for the `/forms` API, so the dashboard renders before the
 * server exposes those routes. Delete this file and the `USE_MOCKS` switch in
 * `services/formApi.ts` once the real endpoints land.
 *
 * It keeps a mutable copy of the seed data, so favouriting, archiving,
 * duplicating and deleting survive a refetch and the filters behave the way
 * they will against the server.
 */

import {
  DEFAULT_SETTINGS,
  type Form,
  type FormDetail,
  type FormDraft,
  type FormContent,
  type FormStats,
  type FormUpdate,
  type ListParams,
  type PublicForm,
  type Question,
  type QuestionType,
} from "../types/form";
import { createField, createOption } from "../lib/fieldTypes";

/** Minutes/hours/days ago as an ISO string, to exercise `timeAgo`. */
const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const SEED: Form[] = [
  {
    id: "f_01",
    title: "Customer Satisfaction Survey",
    description:
      "Quarterly NPS check-in sent to every active account. Five questions, under two minutes.",
    status: "published",
    slug: "customer-satisfaction-survey",
    isFavorite: true,
    isArchived: false,
    // Matches the seeded submissions in `mocks/responses.ts`.
    responseCount: 12,
    views: 1218,
    updatedAt: ago(14),
  },
  {
    id: "f_02",
    title: "Product Feedback — Beta Cohort",
    description:
      "Open-ended feedback from the first 50 beta testers, including willingness to pay.",
    status: "published",
    slug: "product-feedback-beta",
    isFavorite: false,
    isArchived: false,
    responseCount: 47,
    views: 203,
    updatedAt: ago(5 * 60),
  },
  {
    id: "f_03",
    title: "Conference Registration 2027",
    // No description — the card should fall back to "No description yet."
    status: "draft",
    slug: "conference-registration-2027",
    isFavorite: false,
    isArchived: false,
    updatedAt: ago(26 * 60),
  },
  {
    id: "f_04",
    title: "Job Application — Senior Frontend Engineer",
    description:
      "Resume upload, portfolio links, and three short screening questions.",
    status: "published",
    slug: "job-application-senior-frontend",
    isFavorite: true,
    isArchived: false,
    responseCount: 89,
    views: 640,
    updatedAt: ago(3 * 24 * 60),
  },
  {
    id: "f_05",
    title: "Weekly Team Retro",
    description: "What went well, what didn't, what we change next sprint.",
    status: "draft",
    slug: "weekly-team-retro",
    isFavorite: false,
    isArchived: false,
    responseCount: 12,
    views: 31,
    updatedAt: ago(9 * 24 * 60),
  },
  {
    id: "f_06",
    title: "Event Photography Booking Request Form for Weddings and Parties",
    description:
      "Deliberately long title and description to check that the line clamps hold. Captures date, venue, headcount, package tier, and any special requests the client wants to flag ahead of the call.",
    status: "published",
    slug: "event-photography-booking",
    isFavorite: false,
    isArchived: false,
    responseCount: 5,
    views: 94,
    updatedAt: ago(40 * 24 * 60),
  },
  {
    id: "f_07",
    title: "Office Snack Poll",
    description: "Settled the oat milk argument. Archived after the reorder.",
    status: "published",
    slug: "office-snack-poll",
    isFavorite: false,
    isArchived: true,
    responseCount: 61,
    views: 72,
    updatedAt: ago(5 * 30 * 24 * 60),
  },
  {
    id: "f_08",
    title: "Legacy Contact Form",
    description: "Replaced by the new support widget. Kept for the archive.",
    status: "draft",
    slug: "legacy-contact-form",
    isFavorite: true,
    isArchived: true,
    responseCount: 1_204,
    views: 8_930,
    updatedAt: ago(14 * 30 * 24 * 60),
  },
];

let forms: Form[] = [...SEED];

/** The part of a form the list never carries. Keyed by form id. */
type DraftContent = Pick<FormDetail, "theme" | "settings" | "questions">;

const EMPTY_CONTENT: DraftContent = {
  theme: "modern",
  settings: DEFAULT_SETTINGS,
  questions: [],
};

/** Fixed ids, so the seeded responses can refer to these questions. */
const seedField = (
  id: string,
  type: QuestionType,
  label: string,
  options: string[] = [],
): Question => ({
  ...createField(type),
  id,
  label,
  options: options.map((o) => createOption(o)),
});

export const SEED_QUESTIONS: Question[] = [
  seedField("q_name", "short_text", "Your name"),
  seedField("q_rating", "rating", "How would you rate us overall?"),
  seedField("q_recommend", "single_select", "Would you recommend us?", [
    "Definitely",
    "Maybe",
    "No",
  ]),
  seedField("q_features", "multi_select", "Which features do you use?", [
    "Builder",
    "Analytics",
    "Templates",
    "Integrations",
  ]),
  seedField("q_comments", "long_text", "Anything else you'd like to share?"),
];

/**
 * `Form` is the list-level summary and carries no questions, so the builder's
 * content is parked here. Most seed forms have no entry — they are summaries,
 * not real drafts — and fall back to `EMPTY_CONTENT`.
 */
const contentByForm = new Map<string, DraftContent>([
  // One seeded form carries real questions, so the builder, the public page
  // and the Responses table all have something to show before you build one.
  ["f_01", { theme: "modern", settings: DEFAULT_SETTINGS, questions: SEED_QUESTIONS }],
]);

/** Fake network latency, so the loading skeleton is actually visible. */
const delay = <T>(value: T, ms = 250): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

const matchesFilter = (form: Form, filter: ListParams["filter"]) => {
  // Archiving is how a form leaves the working set, so every filter but
  // "archived" hides archived forms — same rule the server uses.
  if (filter === "archived") return form.isArchived;
  if (form.isArchived) return false;

  if (filter === "published") return form.status === "published";
  if (filter === "draft") return form.status === "draft";
  if (filter === "favorites") return form.isFavorite;
  return true;
};

const newId = () => `f_${crypto.randomUUID().slice(0, 8)}`;

const slugify = (title: string) =>
  title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Slug lookup shared with the responses mock. */
export const findPublished = (slug: string) =>
  forms.find((f) => f.slug === slug && f.status === "published");

/** A submission bumps the owner's counter, so the dashboard stats move. */
export const countResponse = (id: string) => {
  forms = forms.map((f) =>
    f.id === id ? { ...f, responseCount: (f.responseCount ?? 0) + 1 } : f,
  );
};

const matchesSearch = (form: Form, search: string) => {
  if (!search) return true;
  const q = search.toLowerCase();
  return (
    form.title.toLowerCase().includes(q) ||
    (form.description ?? "").toLowerCase().includes(q)
  );
};

export const mockFormApi = {
  list: ({ search = "", filter = "all" }: ListParams = {}) =>
    delay(
      forms
        .filter((f) => matchesFilter(f, filter) && matchesSearch(f, search))
        .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    ),

  /** Published forms only: an unpublished one must read as "not found". */
  getPublic: (slug: string): Promise<PublicForm> => {
    const form = findPublished(slug);
    if (!form) return Promise.reject(new Error("Form not available"));

    const content = contentByForm.get(form.id) ?? EMPTY_CONTENT;
    return delay({
      slug: form.slug,
      title: form.title,
      description: form.description,
      ...content,
    });
  },

  stats: (): Promise<FormStats> => {
    const active = forms.filter((f) => !f.isArchived);
    return delay({
      total: active.length,
      published: active.filter((f) => f.status === "published").length,
      draft: active.filter((f) => f.status === "draft").length,
      // Lifetime totals span everything, archived included.
      responses: forms.reduce((sum, f) => sum + (f.responseCount ?? 0), 0),
      views: forms.reduce((sum, f) => sum + (f.views ?? 0), 0),
    });
  },

  create: (draft: FormDraft) => {
    const id = newId();
    const form: Form = {
      id,
      title: draft.title,
      description: draft.description,
      // A new form is never live, whatever it was built from.
      status: "draft",
      // The id suffix keeps the slug unique: two forms from the same template
      // would otherwise collide on `/f/customer-feedback-survey`.
      slug: `${slugify(draft.title)}-${id.slice(2)}`,
      isFavorite: false,
      isArchived: false,
      responseCount: 0,
      views: 0,
      updatedAt: new Date().toISOString(),
    };

    contentByForm.set(id, {
      theme: draft.theme ?? "modern",
      settings: draft.settings ?? DEFAULT_SETTINGS,
      questions: draft.questions,
    });
    forms = [form, ...forms];
    return delay(form);
  },

  get: (id: string): Promise<FormDetail> => {
    const form = forms.find((f) => f.id === id);
    if (!form) return Promise.reject(new Error("Form not found"));
    return delay({ ...form, ...(contentByForm.get(id) ?? EMPTY_CONTENT) });
  },

  /** The builder's autosave: content only, so counters and status survive. */
  saveDraft: (id: string, payload: FormContent): Promise<FormDetail> => {
    const form = forms.find((f) => f.id === id);
    if (!form) return Promise.reject(new Error("Form not found"));

    const updated: Form = {
      ...form,
      title: payload.title,
      description: payload.description,
      updatedAt: new Date().toISOString(),
    };
    forms = forms.map((f) => (f.id === id ? updated : f));

    const content: DraftContent = {
      theme: payload.theme,
      settings: payload.settings,
      questions: payload.questions,
    };
    contentByForm.set(id, content);
    return delay({ ...updated, ...content });
  },

  publish: (id: string, publish: boolean) => {
    const form = forms.find((f) => f.id === id);
    if (!form) return Promise.reject(new Error("Form not found"));

    const updated: Form = {
      ...form,
      status: publish ? "published" : "draft",
      // Publishing is what mints the public URL, so a form that never went
      // live may not have one yet.
      slug: form.slug || `${slugify(form.title)}-${id.slice(2)}`,
      updatedAt: new Date().toISOString(),
    };
    forms = forms.map((f) => (f.id === id ? updated : f));
    return delay(updated);
  },

  remove: (id: string) => {
    forms = forms.filter((f) => f.id !== id);
    contentByForm.delete(id);
    return delay(undefined);
  },

  duplicate: (id: string) => {
    const original = forms.find((f) => f.id === id);
    if (!original) return Promise.reject(new Error("Form not found"));

    const copy: Form = {
      ...original,
      id: newId(),
      title: `${original.title} (copy)`,
      slug: `${original.slug}-copy`,
      status: "draft",
      isFavorite: false,
      isArchived: false,
      responseCount: 0,
      views: 0,
      updatedAt: new Date().toISOString(),
    };
    const content = contentByForm.get(id);
    if (content) contentByForm.set(copy.id, structuredClone(content));
    forms = [copy, ...forms];
    return delay(copy);
  },

  update: (id: string, updates: FormUpdate) => {
    const next = forms.find((f) => f.id === id);
    if (!next) return Promise.reject(new Error("Form not found"));

    const updated: Form = {
      ...next,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    forms = forms.map((f) => (f.id === id ? updated : f));
    return delay(updated);
  },
};
