import { query } from "../../config/db.ts";
import type {
  InsertResponseInput,
  ResponseRecord,
} from "./response.types.ts";

/**
 * All SQL for responses. The same two rules as form.repository.ts hold: the
 * owner is part of every statement an owner issues, via a join on forms, and
 * aliasing happens here so snake_case stops at this file's edge.
 */

const COLUMNS = `r.id,
            r.form            AS "formId",
            r.answers,
            r.completion_time AS "completionTime",
            r.meta,
            r.submitted_at    AS "submittedAt"`;

/**
 * Inserts the row and bumps forms.response_count in one statement.
 *
 * A CTE rather than two queries in a transaction: the counter is denormalised
 * precisely so the dashboard never has to COUNT, which only holds if it cannot
 * drift. One statement is atomic by definition and costs one round trip.
 */
export const insertResponse = async (
  input: InsertResponseInput,
): Promise<ResponseRecord> => {
  const { rows } = await query<ResponseRecord>(
    `WITH inserted AS (
       INSERT INTO responses (form, answers, completion_time, meta)
       VALUES ($1, $2::jsonb, $3, $4::jsonb)
       RETURNING id, form, answers, completion_time, meta, submitted_at
     ), bumped AS (
       UPDATE forms SET response_count = response_count + 1 WHERE id = $1
     )
     SELECT id,
            form            AS "formId",
            answers,
            completion_time AS "completionTime",
            meta,
            submitted_at    AS "submittedAt"
       FROM inserted`,
    [
      input.formId,
      JSON.stringify(input.answers),
      input.completionTime,
      JSON.stringify(input.meta),
    ],
  );

  return rows[0];
};

export const listResponses = async (
  formId: string,
  owner: string,
): Promise<ResponseRecord[]> => {
  const { rows } = await query<ResponseRecord>(
    `SELECT ${COLUMNS}
       FROM responses r
       JOIN forms f ON f.id = r.form
      WHERE r.form = $1 AND f.owner = $2
      ORDER BY r.submitted_at DESC`,
    [formId, owner],
  );

  return rows;
};

/**
 * Deletes one response and decrements its form's counter, owner-scoped.
 *
 * GREATEST(..., 0) because the counter is a running total rather than a
 * derived one: if it ever drifted low, this would otherwise drive it negative
 * and the dashboard would show a negative response count forever.
 */
export const deleteResponse = async (
  id: string,
  owner: string,
): Promise<boolean> => {
  const { rows } = await query<{ formId: string }>(
    `WITH deleted AS (
       DELETE FROM responses r
        USING forms f
        WHERE r.id = $1 AND r.form = f.id AND f.owner = $2
       RETURNING r.form
     ), bumped AS (
       UPDATE forms
          SET response_count = GREATEST(response_count - 1, 0)
        WHERE id = (SELECT form FROM deleted)
     )
     SELECT form AS "formId" FROM deleted`,
    [id, owner],
  );

  return rows.length === 1;
};
