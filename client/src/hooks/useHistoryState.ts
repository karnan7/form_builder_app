import { useCallback, useState } from "react";

const MAX_HISTORY = 100;

/** Two `set`s this close together, on the same `key`, become one undo step. */
const COALESCE_MS = 600;

/**
 * Identifies *what* was edited, so a run of keystrokes in one input collapses
 * into a single entry. `at` comes from the caller: reading the clock inside a
 * state updater would make it impure.
 */
export type EditTag = { key: string; at: number };

type HistoryState<T> = {
  state: T;
  /** Pushes a history entry. Accepts a value or an updater fn, like `setState`. */
  set: (next: T | ((prev: T) => T), edit?: EditTag) => void;
  /**
   * Updates the value *without* touching history. For changes that came from
   * the server and so can't be undone — undoing them would only lie about it.
   */
  replace: (next: T | ((prev: T) => T)) => void;
  /** Replaces the value and clears history — use it when loading. */
  reset: (value: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

/** The stacks live in state, so every transition below can stay pure. */
type Timeline<T> = {
  past: T[];
  present: T;
  future: T[];
  /** What produced the current `present`, for coalescing the next `set`. */
  lastEdit: EditTag | null;
};

const fresh = <T>(present: T): Timeline<T> => ({
  past: [],
  present,
  future: [],
  lastEdit: null,
});

const resolve = <T>(next: T | ((prev: T) => T), present: T) =>
  typeof next === "function" ? (next as (prev: T) => T)(present) : next;

function applySet<T>(
  timeline: Timeline<T>,
  next: T | ((prev: T) => T),
  edit?: EditTag,
): Timeline<T> {
  const { past, present, lastEdit } = timeline;
  const value = resolve(next, present);
  if (value === present) return timeline;

  const merge =
    edit !== undefined &&
    lastEdit !== null &&
    lastEdit.key === edit.key &&
    edit.at - lastEdit.at <= COALESCE_MS;

  return {
    // Merging leaves `past` alone: its top is already the pre-typing value.
    past: merge ? past : [...past, present].slice(-MAX_HISTORY),
    present: value,
    future: [],
    lastEdit: edit ?? null,
  };
}

/** No history entry, and no merging into the previous one either. */
function applyReplace<T>(
  timeline: Timeline<T>,
  next: T | ((prev: T) => T),
): Timeline<T> {
  const value = resolve(next, timeline.present);
  if (value === timeline.present) return timeline;

  return { ...timeline, present: value, lastEdit: null };
}

function applyUndo<T>(timeline: Timeline<T>): Timeline<T> {
  const { past, present, future } = timeline;
  if (past.length === 0) return timeline; // nothing in past to undo, so no change

  return {
    past: past.slice(0, -1), // past without its last item
    present: past.at(-1) as T, // the last past item becomes present
    future: [present, ...future], // old present goes to the front of future
    // Cleared so the next keystroke starts a fresh entry rather than merging
    // into the step we just restored.
    lastEdit: null,
  };
}

function applyRedo<T>(timeline: Timeline<T>): Timeline<T> {
  const { past, present, future } = timeline;
  if (future.length === 0) return timeline;

  return {
    past: [...past, present],
    present: future[0],
    future: future.slice(1),
    lastEdit: null,
  };
}

/**
 * State container with undo/redo. Only values pushed through `set` are
 * undoable, which is why transient UI state has to live outside it.
 *
 * Past and future are state rather than refs: an updater that mutated refs
 * would double-apply under Strict Mode, and flags derived from refs would lag
 * a step behind because React defers the updater until the next render.
 */
export function useHistoryState<T>(initial: T): HistoryState<T> {
  const [timeline, setTimeline] = useState<Timeline<T>>(() => fresh(initial));

  const set = useCallback(
    (next: T | ((prev: T) => T), edit?: EditTag) =>
      setTimeline((current) => applySet(current, next, edit)),
    [],
  );

  const replace = useCallback(
    (next: T | ((prev: T) => T)) =>
      setTimeline((current) => applyReplace(current, next)),
    [],
  );

  const undo = useCallback(() => setTimeline(applyUndo), []);
  const redo = useCallback(() => setTimeline(applyRedo), []);
  const reset = useCallback((value: T) => setTimeline(fresh(value)), []);
  // set:     "the user made a change."     Records history.
  // replace: "this came from the server."  No history entry.
  // reset:   "start fresh from here."      Clears history.
  return {
    state: timeline.present,
    set,
    replace,
    reset,
    undo,
    redo,
    canUndo: timeline.past.length > 0,
    canRedo: timeline.future.length > 0,
  };
}

/* 
Start with past: [0, 1], present: 2, future: [].

set(3): the present moves into the past, the new value becomes the present, and the future is cleared.

before:  past [0,1]     present 2   future []
after:   past [0,1,2]   present 3   future []

undo(): the present moves into the future, and the last past value becomes the present.

before:  past [0,1,2]   present 3   future []
after:   past [0,1]     present 2   future [3]

redo(): the reverse of undo.

before:  past [0,1]     present 2   future [3]
after:   past [0,1,2]   present 3   future [] 
*/
