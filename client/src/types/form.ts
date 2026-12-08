export type FormFilter =
  | "all"
  | "published"
  | "draft"
  | "favorites"
  | "archived";

export type Form = {
  id: string;
  title: string;
  description?: string;
  status: "draft" | "published";
  /** Public URL segment: `/f/{slug}`. */
  slug: string;
  isFavorite: boolean;
  isArchived: boolean;
  responseCount?: number;
  views?: number;
  updatedAt: string;
};

export type ListParams = {
  search?: string;
  filter?: FormFilter;
};

export type FormUpdate = Partial<
  Pick<Form, "title" | "description" | "status" | "isFavorite" | "isArchived">
>;

export type FormStats = {
  total: number; // non-archived forms
  published: number; // non-archived, status "published"
  draft: number; // non-archived, status "draft"
  responses: number; // sum across all forms, including archived
  views: number; // sum across all forms, including archived
};

export const EMPTY_STATS: FormStats = {
  total: 0,
  published: 0,
  draft: 0,
  responses: 0,
  views: 0,
};

export type FormsListProps = {
  forms: Form[];
  loading: boolean;
  error: string | null;
  /** True when the user has typed a search, so an empty list means "no matches". */
  searching: boolean;
  onRetry: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (form: Form) => void;
  onPatch: (id: string, data: FormUpdate) => void;
};
