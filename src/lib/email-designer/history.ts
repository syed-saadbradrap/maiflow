import type { EmailDocument } from "@/lib/email-designer/types";

const MAX_HISTORY = 50;

export type HistoryState = {
  past: EmailDocument[];
  present: EmailDocument;
  future: EmailDocument[];
};

export function createHistory(present: EmailDocument): HistoryState {
  return { past: [], present: structuredClone(present), future: [] };
}

export function pushHistory(state: HistoryState, next: EmailDocument): HistoryState {
  const past = [...state.past, structuredClone(state.present)].slice(-MAX_HISTORY);
  return {
    past,
    present: structuredClone(next),
    future: [],
  };
}

export function undoHistory(state: HistoryState): HistoryState {
  if (!state.past.length) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [structuredClone(state.present), ...state.future],
  };
}

export function redoHistory(state: HistoryState): HistoryState {
  if (!state.future.length) return state;
  const next = state.future[0];
  return {
    past: [...state.past, structuredClone(state.present)],
    present: next,
    future: state.future.slice(1),
  };
}
