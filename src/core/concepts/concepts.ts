import { recentByCard } from '../analytics/accuracy.ts';
import { isWeak, masteryStat, type MasteryStat } from '../analytics/stats.ts';
import type { ContentIndex, IndexConcept, IndexTreeNode } from '../content/contentIndex.ts';
import { compareLabels, compareStrings } from '../content/normalize.ts';
import type { Question } from '../content/types.ts';
import type { Scheduler } from '../scheduler/scheduler.ts';
import { sessionEligible } from '../session/session.ts';
import type { CardState } from '../sync/replay.ts';
import type { ReviewEvent } from '../sync/reviewEvent.ts';

/**
 * Concept graph helpers (SPEC 11, M15a). Everything here is read-only and
 * derived from content plus the review log: concepts never change scheduling.
 */

export type ConceptLookup = ReadonlyMap<string, IndexConcept>;

export function conceptLookup(index: ContentIndex): ConceptLookup {
  return new Map((index.concepts ?? []).map((c) => [c.id, c]));
}

/** The question's concepts, in the order the question lists them (unknown IDs skipped). */
export function conceptsOf(question: Question, concepts: ConceptLookup): IndexConcept[] {
  return (question.concepts ?? []).flatMap((id) => {
    const c = concepts.get(id);
    return c ? [c] : [];
  });
}

/**
 * Concepts the question's concepts build on: the `from` end of `prerequisite`
 * edges pointing at one of them, minus concepts the question already lists.
 */
export function buildsOn(question: Question, index: ContentIndex): IndexConcept[] {
  const own = new Set(question.concepts ?? []);
  const lookup = conceptLookup(index);
  const seen = new Set<string>();
  const out: IndexConcept[] = [];
  for (const e of index.conceptEdges ?? []) {
    if (e.relation !== 'prerequisite' || !own.has(e.to) || own.has(e.from)) continue;
    if (seen.has(e.from)) continue;
    const c = lookup.get(e.from);
    if (!c) continue;
    seen.add(e.from);
    out.push(c);
  }
  return out;
}

export interface RelatedOptions {
  /** Question IDs never to suggest (e.g. everything already in the session). */
  readonly exclude?: ReadonlySet<string>;
  readonly limit?: number;
}

/**
 * Loaded questions related to `question` (SPEC 10.2): marked confusable
 * (either direction) or sharing a concept. Ranked confusable first, then by
 * shared concepts, then same topic, then ID; deterministic.
 */
export function relatedQuestions(
  question: Question,
  loaded: ReadonlyMap<string, Question>,
  { exclude, limit = 3 }: RelatedOptions = {},
): Question[] {
  const own = new Set(question.concepts ?? []);
  const confusable = new Set(question.confusable_with ?? []);
  const scored: { q: Question; confusable: number; shared: number; topic: number }[] = [];
  for (const q of sessionEligible([...loaded.values()])) {
    if (q.id === question.id || exclude?.has(q.id)) continue;
    const isConfusable = confusable.has(q.id) || (q.confusable_with ?? []).includes(question.id);
    const shared = (q.concepts ?? []).filter((c) => own.has(c)).length;
    if (!isConfusable && shared === 0) continue;
    scored.push({
      q,
      confusable: isConfusable ? 1 : 0,
      shared,
      topic: q.topic === question.topic ? 1 : 0,
    });
  }
  scored.sort(
    (a, b) =>
      b.confusable - a.confusable ||
      b.shared - a.shared ||
      b.topic - a.topic ||
      compareStrings(a.q.id, b.q.id),
  );
  return scored.slice(0, limit).map((s) => s.q);
}

export interface ConceptStat extends MasteryStat {
  readonly concept: IndexConcept;
  /** Title of the pack that declares the concept. */
  readonly subjectLabel: string;
  readonly weak: boolean;
}

export interface ConceptStatsInput {
  readonly index: ContentIndex;
  readonly cards: ReadonlyMap<string, CardState>;
  readonly scheduler: Scheduler;
  readonly now: number;
  readonly events: readonly ReviewEvent[];
}

/**
 * Concept mastery (SPEC 11 phase 2): the topic statistics of Stats, applied
 * to each concept's verified questions. Concepts without verified questions
 * are left out. Derived from the log and the index only.
 */
export function conceptStats(input: ConceptStatsInput): ConceptStat[] {
  const { index, cards, scheduler, now, events } = input;
  const recent = recentByCard(events, now);
  const titles = new Map(index.packs.map((p) => [p.id, p.title]));
  return (index.concepts ?? [])
    .filter((c) => c.questionIds.length > 0)
    .map((concept) => {
      const s = masteryStat(concept.questionIds, cards, scheduler, now, recent);
      return {
        ...s,
        concept,
        subjectLabel: titles.get(concept.pack) ?? concept.pack,
        weak: isWeak(s.accuracy),
      };
    });
}

/** Weakest first: lowest recent accuracy, concepts without recent answers last, then by label. */
export function sortConceptStats(stats: readonly ConceptStat[]): ConceptStat[] {
  return [...stats].sort((a, b) => {
    const sa = a.accuracy.share;
    const sb = b.accuracy.share;
    if (sa !== null && sb !== null && sa !== sb) return sa - sb;
    if (sa === null && sb !== null) return 1;
    if (sa !== null && sb === null) return -1;
    return compareLabels(a.concept.label, b.concept.label);
  });
}

/** Where a topic sits in the tree: its subject and branch (for Library links). */
export interface TopicPlace {
  readonly subjectId: string;
  readonly branchId?: string;
}

export function topicPlaces(index: ContentIndex): Map<string, TopicPlace> {
  const places = new Map<string, TopicPlace>();
  const visit = (node: IndexTreeNode, subject?: string, branch?: string): void => {
    if (node.kind === 'topic' && subject) {
      places.set(node.id, { subjectId: subject, ...(branch ? { branchId: branch } : {}) });
      return;
    }
    for (const child of node.children) {
      visit(
        child,
        node.kind === 'subject' ? node.id : subject,
        node.kind === 'branch' ? node.id : branch,
      );
    }
  };
  for (const root of index.tree) visit(root);
  return places;
}

/** Concept statistics grouped by subject (pack), in index pack order. */
export function groupBySubject(
  stats: readonly ConceptStat[],
  index: ContentIndex,
): { readonly pack: string; readonly label: string; readonly concepts: ConceptStat[] }[] {
  return index.packs.flatMap((p) => {
    const concepts = sortConceptStats(stats.filter((s) => s.concept.pack === p.id));
    return concepts.length > 0 ? [{ pack: p.id, label: p.title, concepts }] : [];
  });
}
