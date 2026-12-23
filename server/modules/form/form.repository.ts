import { pooled, query, type Executor } from "../../config/db.ts";
import type {
  FormListItem,
  FormRecord,
  FormStats,
  InsertFormInput,
  ListFilters,
  UpdateFormInput,
} from "./form.types.ts";

/**
 * All SQL for forms. Two rules hold throughout:
 *
 *  1. `owner` is part of every WHERE clause, never a check performed
 *     afterwards in the service. Fetch-then-verify costs an extra round trip
 *     and leaves a window between the two; putting it in the statement closes
 *     both. A zero-row result is then indistinguishable from "does not exist",
 *     which is also the answer we want to give — a 403 would confirm that
 *     somebody else's form exists at that id.
 *
 *  2. Column names are aliased here and nowhere else, so snake_case stops at
 *     this file's edge. Same approach as auth.repository.ts.
 */

/**
 * The card projection. `questions` is summarised rather than selected:
 * jsonb_array_length reads the count without shipping the array.
 */
const LIST_COLUMNS = `id,
            title,
            description,
            status,
            theme,
            slug,
            jsonb_array_length(questions) AS "questionCount",
            response_count AS "responseCount",
            views,
            is_favorite    AS "isFavorite",
            is_archived    AS "isArchived",
            published_at   AS "publishedAt",
            created_at     AS "createdAt",
            updated_at     AS "updatedAt"`;

const FULL_COLUMNS = `${LIST_COLUMNS},
            questions,
            settings`;

/* -------------------------------------------------------------------------- */
/*                                   reading                                  */
/* -------------------------------------------------------------------------- */

/**
 * Translates a dashboard filter into SQL.
 *
 * Note that `archived` is the only one that looks at archived forms at all —
 * every other filter is implicitly "and not archived", which is what makes
 * archiving useful as a way to clear the working set. That shape also matches
 * idx_forms_owner (owner, is_archived, updated_at DESC) exactly.
 */
const filterClause = (filter: ListFilters["filter"]): string => {
  switch (filter) {
    case "archived":
      return "is_archived = true";
    case "published":
      return "is_archived = false AND status = 'published'";
    case "draft":
      return "is_archived = false AND status = 'draft'";
    case "favorites":
      return "is_archived = false AND is_favorite = true";
    case "all":
    default:
      return "is_archived = false";
  }
};

/**
 * `%` and `_` are wildcards to ILIKE, so a user typing one would silently get
 * pattern matching instead of the literal character they meant. Backslash is
 * LIKE's default escape, and has to be escaped first or it would escape the
 * escapes.
 */
const escapeLike = (term: string): string =>
  term.replace(/[\\%_]/g, String.raw`\$&`);

export const listForms = async (
  owner: string,
  { search, filter }: ListFilters,
): Promise<FormListItem[]> => {
  const conditions = [`owner = $1`, filterClause(filter)];
  const params: unknown[] = [owner];

  if (search) {
    params.push(`%${escapeLike(search)}%`);
    // Title only. Searching description as well would need a different index
    // to stay cheap, and the dashboard presents this as "find a form by name".
    conditions.push(`title ILIKE $${params.length}`);
  }

  const { rows } = await query<FormListItem>(
    `SELECT ${LIST_COLUMNS}
       FROM forms
      WHERE ${conditions.join(" AND ")}
      ORDER BY updated_at DESC`,
    params,
  );

  return rows;
};

export const findFormById = async (
  id: string,
  owner: string,
  exec: Executor = pooled,
): Promise<FormRecord | null> => {
  const { rows } = await exec.query<FormRecord>(
    `SELECT ${FULL_COLUMNS}
       FROM forms
      WHERE id = $1 AND owner = $2
      LIMIT 1`,
    [id, owner],
  );

  return rows[0] ?? null;
};

/** The public form page: reached by slug, with no owner to check against. */
export const findPublishedFormBySlug = async (
  slug: string,
): Promise<FormRecord | null> => {
  const { rows } = await query<FormRecord>(
    `SELECT ${FULL_COLUMNS}
       FROM forms
      WHERE slug = $1 AND status = 'published' AND is_archived = false
      LIMIT 1`,
    [slug],
  );

  return rows[0] ?? null;
};

/**
 * Counts one visit to the public page.
 *
 * Every load, with no deduplication: a refresh is a second view. Doing better
 * means remembering who has already been seen, which is a table and a cookie
 * this form does not otherwise need. It matters because conversionRate divides
 * responses by this number, so the rate reads low rather than wrong.
 *
 * Deliberately not awaited by its caller — see getPublicForm in form.service.ts.
 */
export const incrementViews = async (slug: string): Promise<void> => {
  await query(
    `UPDATE forms
        SET views = views + 1
      WHERE slug = $1 AND status = 'published' AND is_archived = false`,
    [slug],
  );
};

/**
 * Every dashboard aggregate in one round trip.
 *
 * COUNT and SUM return bigint, which node-postgres hands back as a *string*
 * rather than a number — it cannot know the value fits in a double. The ::int
 * casts make Postgres do the narrowing, so these arrive as numbers and the
 * client is not quietly adding "3" + "4".
 *
 * COALESCE because SUM over no rows is null, and a new user with no forms
 * should see 0, not null.
 */
export const getFormStats = async (owner: string): Promise<FormStats> => {
  const { rows } = await query<FormStats>(
    `SELECT
        COUNT(*) FILTER (WHERE is_archived = false)::int AS total,
        COUNT(*) FILTER (WHERE is_archived = false
                           AND status = 'published')::int AS published,
        COUNT(*) FILTER (WHERE is_archived = false
                           AND status = 'draft')::int AS draft,
        COALESCE(SUM(response_count) FILTER (WHERE is_archived = false), 0)::int AS responses,
        COALESCE(SUM(views) FILTER (WHERE is_archived = false), 0)::int AS views
       FROM forms
      WHERE owner = $1`,
    [owner],
  );

  return rows[0];
};

/* -------------------------------------------------------------------------- */
/*                                   writing                                  */
/* -------------------------------------------------------------------------- */

/**
 * `status`, `published_at`, `views`, `response_count`, `is_favorite` and
 * `is_archived` are left to their column defaults rather than passed in. A new
 * form is a draft with nothing recorded against it, and spelling that out here
 * would create a second place for it to be decided.
 */
export const insertForm = async (
  input: InsertFormInput,
  exec: Executor = pooled,
): Promise<FormRecord> => {
  const { rows } = await exec.query<FormRecord>(
    `INSERT INTO forms (owner, title, description, theme, slug, questions, settings)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
     RETURNING ${FULL_COLUMNS}`,
    [
      input.owner,
      input.title,
      input.description,
      input.theme,
      input.slug,
      JSON.stringify(input.questions),
      JSON.stringify(input.settings),
    ],
  );

  return rows[0];
};

/**
 * Maps the update surface onto columns.
 *
 * Interpolating `col` into the statement below is safe precisely because the
 * values come from this object and never from a request: the key is looked up
 * here, so an attacker-supplied key finds no entry and contributes no SQL.
 */
const SCALAR_COLUMNS: Record<string, string> = {
  title: "title",
  description: "description",
  theme: "theme",
  status: "status",
  isFavorite: "is_favorite",
  isArchived: "is_archived",
  publishedAt: "published_at",
};

const JSON_COLUMNS: Record<string, string> = {
  questions: "questions",
  settings: "settings",
};

export const updateForm = async (
  id: string,
  owner: string,
  patch: UpdateFormInput,
  exec: Executor = pooled,
): Promise<FormRecord | null> => {
  const sets: string[] = [];
  const params: unknown[] = [id, owner];

  for (const [key, col] of Object.entries(SCALAR_COLUMNS)) {
    const value = patch[key as keyof UpdateFormInput];
    if (value !== undefined) {
      params.push(value);
      sets.push(`${col} = $${params.length}`);
    }
  }

  // jsonb columns take a stringified value plus an explicit cast; handing
  // node-postgres a JS array would arrive as a Postgres array literal.
  for (const [key, col] of Object.entries(JSON_COLUMNS)) {
    const value = patch[key as keyof UpdateFormInput];
    if (value !== undefined) {
      params.push(JSON.stringify(value));
      sets.push(`${col} = $${params.length}::jsonb`);
    }
  }

  // updateBody rejects an empty patch, so this is a guard against a service
  // bug rather than a user one — but an UPDATE with no SET clause is a syntax
  // error, so it cannot simply fall through.
  if (sets.length === 0) return findFormById(id, owner, exec);

  sets.push("updated_at = now()");

  const { rows } = await exec.query<FormRecord>(
    `UPDATE forms
        SET ${sets.join(", ")}
      WHERE id = $1 AND owner = $2
      RETURNING ${FULL_COLUMNS}`,
    params,
  );

  return rows[0] ?? null;
};

/**
 * Copies a form in one statement.
 *
 * INSERT ... SELECT rather than read-then-write: it is atomic, it saves a
 * round trip, and the ownership check lives in the SELECT — a form belonging
 * to someone else matches no rows, so nothing is inserted and the caller gets
 * null. The columns left out of the list (status, counters, published_at,
 * flags) fall to their defaults, which is exactly the reset a copy wants.
 *
 * The title can exceed createBody's limit once " (copy)" is appended — the
 * column itself is unbounded text, so this succeeds, but a later PATCH of that
 * title would fail validation. Trim here if that becomes annoying in practice.
 */
export const duplicateForm = async (
  id: string,
  owner: string,
  slug: string,
): Promise<FormRecord | null> => {
  const { rows } = await query<FormRecord>(
    `INSERT INTO forms (owner, title, description, theme, slug, questions, settings)
     SELECT owner, title || ' (copy)', description, theme, $3, questions, settings
       FROM forms
      WHERE id = $1 AND owner = $2
     RETURNING ${FULL_COLUMNS}`,
    [id, owner, slug],
  );

  return rows[0] ?? null;
};

/**
 * Returns whether a row was removed, so the service can answer 404 without a
 * preceding SELECT. Responses go with it via ON DELETE CASCADE.
 */
export const deleteForm = async (
  id: string,
  owner: string,
): Promise<boolean> => {
  const { rowCount } = await query(
    `DELETE FROM forms WHERE id = $1 AND owner = $2`,
    [id, owner],
  );

  return rowCount === 1;
};

/**
 * Whether a slug is already taken, for the service's generate-and-retry loop.
 * Not owner-scoped: slugs address the public form page, so they are unique
 * across the whole table.
 */
export const slugExists = async (slug: string): Promise<boolean> => {
  const { rowCount } = await query(
    `SELECT 1 FROM forms WHERE slug = $1 LIMIT 1`,
    [slug],
  );

  return rowCount === 1;
};
