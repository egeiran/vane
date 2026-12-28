import { create } from 'zustand';

import type { Past, PastHabit } from './backfill';

/**
 * Merkene for vaner som lages nå, så skjemaet, oppstarten og kalenderarket deler dem. Lagres ikke:
 * de legges inn på vanen når den lagres (`applyPast`).
 */
type PastState = {
  marks: Record<string, Past>;
  /** Vanen kalenderarket viser. */
  shown: { key: string; habit: PastHabit } | null;
  setMarks: (key: string, past: Past) => void;
  show: (key: string, habit: PastHabit) => void;
  forget: (key: string) => void;
};

export const usePast = create<PastState>()((set) => ({
  marks: {},
  shown: null,
  setMarks: (key, past) => set((s) => ({ marks: { ...s.marks, [key]: past } })),
  show: (key, habit) => set({ shown: { key, habit } }),
  forget: (key) =>
    set((s) => {
      const { [key]: _gone, ...marks } = s.marks;
      return { marks, shown: s.shown?.key === key ? null : s.shown };
    }),
}));
