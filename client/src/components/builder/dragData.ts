import type { QuestionType } from "../../types/form";

/**
 * dnd-kit types `active.data.current` as `any`, so the two drag sources share
 * this tagged payload and the guard below instead of a cast at each use.
 */
export type PaletteDragData = { fromPalette: true; type: QuestionType };

export const paletteDragData = (type: QuestionType): PaletteDragData => ({
  fromPalette: true,
  type,
});

export function isPaletteDrag(data: unknown): data is PaletteDragData {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { fromPalette?: unknown }).fromPalette === true
  );
}
