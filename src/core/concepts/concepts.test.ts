import { describe, expect, it } from 'vitest';
import type { ContentIndex, IndexConcept } from '../content/contentIndex.ts';
import { mcq } from '../content/fixtures.test-util.ts';
import { emptyCounts } from '../content/report.ts';
import type { Question } from '../content/types.ts';
import { DAY_MS } from '../scheduler/day.ts';
import { fsrsScheduler } from '../scheduler/fsrsScheduler.ts';
import { reviewEvent } from '../storageContract.test-util.ts';
import { replayCards } from '../sync/replay.ts';
import type { ReviewEvent } from '../sync/reviewEvent.ts';
import {
  buildsOn,
  conceptLookup,
  conceptsOf,
  conceptStats,
  relatedQuestions,
  sortConceptStats,
  topicPlaces,
} from './concepts.ts';

const v = { status: 'verified' as const, verified_on: '2026-02-01' };
const concept = (id: string, questionIds: string[] = [], pack = 'p'): IndexConcept => ({
  id,
  label: id.toUpperCase(),
  pack,
  questionIds,
});

const INDEX: ContentIndex = {
  version: 4,
  packs: [],
  tree: [],
  concepts: [concept('a'), concept('b'), concept('c'), concept('d')],
  conceptEdges: [
    { from: 'a', to: 'b', relation: 'prerequisite' },
    { from: 'c', to: 'b', relation: 'related' },
    { from: 'd', to: 'b', relation: 'prerequisite' },
    { from: 'b', to: 'c', relation: 'prerequisite' },
  ],
};

const map = (qs: Question[]) => new Map(qs.map((q) => [q.id, q]));

describe('conceptsOf and buildsOn', () => {
  const q = mcq({ id: 'q', concepts: ['b', 'missing'], ...v });

  it('lists known concepts in the question order', () => {
    expect(conceptsOf(q, conceptLookup(INDEX)).map((c) => c.id)).toEqual(['b']);
  });

  it('follows prerequisite edges into the question concepts only', () => {
    expect(buildsOn(q, INDEX).map((c) => c.id)).toEqual(['a', 'd']);
    // A prerequisite the question already lists is not repeated.
    expect(buildsOn(mcq({ concepts: ['a', 'b'] }), INDEX).map((c) => c.id)).toEqual(['d']);
    expect(buildsOn(mcq({}), INDEX)).toEqual([]);
  });
});

describe('relatedQuestions', () => {
  const q = mcq({ id: 'q', topic: 't1', concepts: ['a', 'b'], confusable_with: ['x'], ...v });
  const loaded = map([
    q,
    mcq({ id: 'one-shared-other-topic', topic: 't2', concepts: ['a'], ...v }),
    mcq({ id: 'one-shared-same-topic', topic: 't1', concepts: ['b'], ...v }),
    mcq({ id: 'two-shared', topic: 't2', concepts: ['a', 'b'], ...v }),
    mcq({ id: 'x', topic: 't3', ...v }),
    mcq({ id: 'back-confusable', topic: 't3', confusable_with: ['q'], ...v }),
    mcq({ id: 'same-topic-only', topic: 't1', ...v }),
    mcq({ id: 'draft', topic: 't1', concepts: ['a'] }),
  ]);

  it('ranks confusable, then shared concepts, then same topic, then ID', () => {
    expect(relatedQuestions(q, loaded, { limit: 10 }).map((r) => r.id)).toEqual([
      'back-confusable',
      'x',
      'two-shared',
      'one-shared-same-topic',
      'one-shared-other-topic',
    ]);
  });

  it('respects the limit and exclusions', () => {
    expect(relatedQuestions(q, loaded).map((r) => r.id)).toEqual([
      'back-confusable',
      'x',
      'two-shared',
    ]);
    const exclude = new Set(['back-confusable', 'x']);
    expect(relatedQuestions(q, loaded, { exclude, limit: 1 }).map((r) => r.id)).toEqual([
      'two-shared',
    ]);
  });

  it('finds nothing for a question without links', () => {
    expect(relatedQuestions(mcq({ id: 'lonely', ...v }), loaded)).toEqual([]);
  });
});

describe('conceptStats', () => {
  const scheduler = fsrsScheduler();
  const NOW = Date.UTC(2026, 10, 24, 12);
  let seq = 0;
  const ev = (cardId: string, ts: number, correct = true): ReviewEvent =>
    reviewEvent({
      eventId: `e${String((seq += 1)).padStart(4, '0')}`,
      cardId,
      ts,
      mode: 'scheduled',
      correct,
      rating: correct ? 'good' : 'again',
    });
  const index: ContentIndex = {
    version: 4,
    packs: [
      {
        id: 'p',
        title: 'Pack P',
        description: '',
        version: '1',
        language: 'en',
        license: 'CC-BY-4.0',
        accent: 'gold',
        domainPath: [],
        bytes: 1,
        file: 'packs/p.json',
        topics: [],
        counts: emptyCounts(),
      },
    ],
    tree: [],
    concepts: [
      concept('weak', ['w1', 'w2']),
      concept('strong', ['s1']),
      concept('quiet', ['q1']),
      concept('empty', []),
    ],
  };
  const events = [
    ev('w1', NOW - 3 * DAY_MS, false),
    ev('w1', NOW - 2 * DAY_MS, false),
    ev('w2', NOW - DAY_MS),
    ev('s1', NOW - DAY_MS),
    ev('q1', NOW - 90 * DAY_MS),
  ];
  const stats = conceptStats({
    index,
    cards: replayCards(events, scheduler),
    scheduler,
    now: NOW,
    events,
  });

  it('derives accuracy, coverage and weakness per concept from the log', () => {
    expect(stats.map((s) => s.concept.id)).toEqual(['weak', 'strong', 'quiet']);
    const weak = stats.find((s) => s.concept.id === 'weak');
    expect(weak).toMatchObject({ weak: true, started: 2, verified: 2, subjectLabel: 'Pack P' });
    expect(weak?.accuracy).toEqual({ answered: 3, right: 1, share: 1 / 3 });
    expect(stats.find((s) => s.concept.id === 'strong')?.weak).toBe(false);
    expect(stats.find((s) => s.concept.id === 'quiet')?.accuracy.share).toBeNull();
  });

  it('sorts weakest first and unanswered last', () => {
    expect(sortConceptStats(stats).map((s) => s.concept.id)).toEqual(['weak', 'strong', 'quiet']);
  });
});

describe('topicPlaces', () => {
  it('maps topics to their subject and branch', () => {
    const leaf = (id: string, kind: 'domain' | 'subject' | 'branch' | 'topic', children = []) => ({
      id,
      label: id,
      kind,
      packs: [],
      counts: emptyCounts(),
      children,
    });
    const index: ContentIndex = {
      version: 4,
      packs: [],
      tree: [
        {
          ...leaf('d', 'domain'),
          children: [
            {
              ...leaf('s', 'subject'),
              children: [
                { ...leaf('b', 'branch'), children: [leaf('t', 'topic')] },
                leaf('t0', 'topic'),
              ],
            },
          ],
        },
      ],
    };
    const places = topicPlaces(index);
    expect(places.get('t')).toEqual({ subjectId: 's', branchId: 'b' });
    expect(places.get('t0')).toEqual({ subjectId: 's' });
  });
});
