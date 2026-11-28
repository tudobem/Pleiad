import type { Stats } from '../analytics/stats.ts';
import type { ContentIndex, IndexConcept } from '../content/contentIndex.ts';
import { compareStrings } from '../content/normalize.ts';
import { questionLookup } from '../library/lookup.ts';
import type { ReviewEvent } from '../sync/reviewEvent.ts';
import type { MapStar } from './layout.ts';

/**
 * A topic's star (SPEC 11): empty (no verified questions), unlit (nothing
 * started) or lit. A lit star's brightness follows 30-day accuracy (Martin's
 * choice, M15): 1 started but no recent answers, 2 below 50%, 3 below 80%,
 * 4 from 80%. Derived from the log and the index only.
 */
export type StarState =
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'unlit';
      readonly verified: number;
    }
  | {
      readonly kind: 'lit';
      readonly brightness: 1 | 2 | 3 | 4;
      readonly weak: boolean;
      readonly started: number;
      readonly verified: number;
      /** 30-day share right, null without recent answers. */
      readonly accuracy: number | null;
    };

export function brightnessOf(accuracy: number | null): 1 | 2 | 3 | 4 {
  if (accuracy === null) return 1;
  if (accuracy < 0.5) return 2;
  if (accuracy < 0.8) return 3;
  return 4;
}

export function starStates(stats: Stats): Map<string, StarState> {
  const out = new Map<string, StarState>();
  for (const t of stats.topics) {
    if (t.started === 0) {
      out.set(t.id, { kind: 'unlit', verified: t.verified });
      continue;
    }
    out.set(t.id, {
      kind: 'lit',
      brightness: brightnessOf(t.accuracy.share),
      weak: t.weak,
      started: t.started,
      verified: t.verified,
      accuracy: t.accuracy.share,
    });
  }
  return out;
}

/** State of a star; topics Stats skips (no verified questions) are empty. */
export function stateOf(states: ReadonlyMap<string, StarState>, topicId: string): StarState {
  return states.get(topicId) ?? { kind: 'empty' };
}

/** How many of the given stars are lit. */
export function litCount(
  stars: readonly MapStar[],
  states: ReadonlyMap<string, StarState>,
): number {
  return stars.filter((s) => stateOf(states, s.topicId).kind === 'lit').length;
}

/** Subjects with at least one active pack, in tree order. */
export function activeSubjects(index: ContentIndex, activePacks: readonly string[]): string[] {
  const active = new Set(activePacks);
  const out: string[] = [];
  const visit = (node: ContentIndex['tree'][number]): void => {
    if (node.kind === 'subject') {
      if (node.packs.some((p) => active.has(p))) out.push(node.id);
      return;
    }
    node.children.forEach(visit);
  };
  index.tree.forEach(visit);
  return out;
}

/**
 * The subject the Today hero shows (DESIGN 4.1): that of the most recent
 * answer in an active subject, else the first active subject.
 */
export function currentSubject(
  index: ContentIndex,
  events: readonly ReviewEvent[],
  activePacks: readonly string[],
): string | undefined {
  const subjects = activeSubjects(index, activePacks);
  const allowed = new Set(subjects);
  const lookup = questionLookup(index);
  let best: { ts: number; subject: string } | undefined;
  for (const e of events) {
    const subject = lookup.subjectOf(e.cardId);
    if (!subject || !allowed.has(subject)) continue;
    if (!best || e.ts >= best.ts) best = { ts: e.ts, subject };
  }
  return best?.subject ?? subjects[0];
}

/**
 * Concept of the day (SPEC 10.4): among concepts of active packs that have
 * verified questions, sorted by ID, the one at `day mod n`. Changes at the
 * 04:00 day boundary and visits every concept in turn.
 */
export function conceptOfTheDay(
  index: ContentIndex,
  activePacks: readonly string[],
  day: number,
): IndexConcept | undefined {
  const active = new Set(activePacks);
  const pool = (index.concepts ?? [])
    .filter((c) => active.has(c.pack) && c.questionIds.length > 0)
    .sort((a, b) => compareStrings(a.id, b.id));
  if (pool.length === 0) return undefined;
  return pool[((day % pool.length) + pool.length) % pool.length];
}
