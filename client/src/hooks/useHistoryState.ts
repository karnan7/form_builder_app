import { useCallback, useState } from "react";

const MAX_HISTORY = 100;

type HistoryState<T> = {
  state: T;
  /** Pushes a history entry. Accepts a value or an updater fn, like `setState`. */
  set: (next: T | ((prev: T) => T)) => void;
  /** Replaces the value *without* a history entry — use it when loading. */
  reset: (value: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

/** The stacks live in state, so every transition below can stay pure. */
type Timeline<T> = { past: T[]; present: T; future: T[] };

const fresh = <T>(present: T): Timeline<T> => ({
  past: [],
  present,
  future: [],
});

function applySet<T>(
  timeline: Timeline<T>,
  next: T | ((prev: T) => T),
): Timeline<T> {
  const { past, present } = timeline;
  const value =
    typeof next === "function" ? (next as (prev: T) => T)(present) : next;
  if (value === present) return timeline;

  return {
    past: [...past, present].slice(-MAX_HISTORY),
    present: value,
    future: [],
  };
}

function applyUndo<T>(timeline: Timeline<T>): Timeline<T> {
  const { past, present, future } = timeline;
  if (past.length === 0) return timeline; // nothing in past to undo, so no change

  return {
    past: past.slice(0, -1), // past without its last item
    present: past.at(-1) as T, // the last past item becomes present
    future: [present, ...future], // old present goes to the front of future
  };
}

function applyRedo<T>(timeline: Timeline<T>): Timeline<T> {
  const { past, present, future } = timeline;
  if (future.length === 0) return timeline;

  return {
    past: [...past, present],
    present: future[0],
    future: future.slice(1),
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
    (next: T | ((prev: T) => T)) =>
      setTimeline((current) => applySet(current, next)),
    [],
  );

  const undo = useCallback(() => setTimeline(applyUndo), []);
  const redo = useCallback(() => setTimeline(applyRedo), []);
  const reset = useCallback((value: T) => setTimeline(fresh(value)), []);
  // set: "the user made a change." It records history.
  // reset: "start fresh from here." It clears history.
  return {
    state: timeline.present,
    set,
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
