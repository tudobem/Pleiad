import { describe, expect, it } from 'vitest';
import type { Stats, TopicStat } from '../analytics/stats.ts';
import type { ContentIndex, IndexConcept, IndexTreeNode } from '../content/contentIndex.ts';
import { emptyCounts } from '../content/report.ts';
import { reviewEvent } from '../storageContract.test-util.ts';
import { CELL, CELL_GAP, constellationLayout, unitHash } from './layout.ts';
import {
  activeSubjects,
  brightnessOf,
  conceptOfTheDay,
  currentSubject,
  litCount,
  starStates,
  stateOf,
} from './stars.ts';

const node = (
  id: string,
  kind: IndexTreeNode['kind'],
  children: IndexTreeNode[] = [],
  extra: Partial<IndexTreeNode> = {},
): IndexTreeNode => ({
  id,
  label: `${id} label`,
  kind,
  packs: [],
  counts: emptyCounts(),
  children,
  ...extra,
});
const topic = (id: string, questionIds: string[] = []) => node(id, 'topic', [], { questionIds });
const branch = (id: string, n: number) =>
  node(
    id,
    'branch',
    Array.from({ length: n }, (_, i) => topic(`${id}-t${i}`, [`${id}-q${i}`])),
  );

const concept = (id: string, topicId: string, pack = 'pa', ids = ['x']): IndexConcept => ({
  id,
  label: id,
  topic: topicId,
  pack,
  questionIds: ids,
});

const INDEX: ContentIndex = {
  version: 4,
  packs: [],
  tree: [
    node('d1', 'domain', [
      node('sa', 'subject', [branch('a1', 5), branch('a2', 8), branch('a3', 3), branch('a4', 6)], {
        packs: ['pa'],
      }),
    ]),
    node('d2', 'domain', [
      node('sb', 'subject', [branch('b1', 4), topic('loose', ['loose-q'])], { packs: ['pb'] }),
    ]),
  ],
  concepts: [
    concept('c1', 'a1-t0'),
    concept('c2', 'a3-t2'),
    concept('c3', 'b1-t0', 'pb'),
    concept('c4', 'a1-t1'),
    concept('c5', 'a1-t4', 'pa', []),
  ],
  conceptEdges: [
    { from: 'c1', to: 'c2', relation: 'prerequisite' },
    // Same pair again, other direction: one line only.
    { from: 'c2', to: 'c1', relation: 'prerequisite' },
    // Across subjects: no line.
    { from: 'c1', to: 'c3', relation: 'prerequisite' },
    // Same arm (branch a1): the figure already joins them.
    { from: 'c1', to: 'c4', relation: 'prerequisite' },
    { from: 'c5', to: 'c1', relation: 'prerequisite' },
    { from: 'c2', to: 'c4', relation: 'related' },
  ],
};

describe('constellationLayout', () => {
  const layout = constellationLayout(INDEX);

  it('places every topic, one cell per subject, inside its cell', () => {
    expect(layout.subjects.map((s) => [s.id, s.x])).toEqual([
      ['sa', 0],
      ['sb', CELL + CELL_GAP],
    ]);
    expect(layout.stars).toHaveLength(22 + 5);
    for (const s of layout.stars) {
      const cell = layout.subjects.find((c) => c.id === s.subjectId);
      expect(cell).toBeTruthy();
      if (!cell) continue;
      expect(s.x).toBeGreaterThan(cell.x);
      expect(s.x).toBeLessThan(cell.x + cell.size);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(cell.size);
    }
    expect(layout.width).toBe(2 * CELL + CELL_GAP);
    expect(layout.stars.find((s) => s.topicId === 'loose')).not.toHaveProperty('branchId');
  });

  it('keeps stars apart', () => {
    let min = Infinity;
    for (const a of layout.stars) {
      for (const b of layout.stars) {
        if (a === b) continue;
        min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y));
      }
    }
    expect(min).toBeGreaterThan(30);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(constellationLayout(INDEX))).toBe(JSON.stringify(layout));
    expect(unitHash('abc')).toBe(unitHash('abc'));
    expect(unitHash('abc')).not.toBe(unitHash('abd'));
  });

  it('draws figure lines along branches and prerequisite lines within a subject', () => {
    const figure = layout.lines.filter((l) => l.kind === 'figure');
    // Each arm of n topics has n - 1 lines.
    expect(figure).toHaveLength(4 + 7 + 2 + 5 + 3);
    expect(layout.lines.filter((l) => l.kind === 'prerequisite')).toEqual([
      { from: 'a1-t0', to: 'a3-t2', kind: 'prerequisite' },
    ]);
  });
});

describe('star states', () => {
  const stat = (id: string, started: number, answered: number, right: number): TopicStat => ({
    id,
    label: id,
    subjectId: 'sa',
    subjectLabel: 'sa',
    retention: null,
    started,
    verified: 3,
    coverage: started / 3,
    accuracy: { answered, right, share: answered ? right / answered : null },
    weak: answered >= 3 && right / answered < 0.7,
  });
  const stats: Stats = {
    overall: {
      retention: null,
      started: 0,
      verified: 0,
      coverage: 0,
      accuracy: { answered: 0, right: 0, share: null },
    },
    subjects: [],
    topics: [
      stat('new', 0, 0, 0),
      stat('quiet', 1, 0, 0),
      stat('weak', 2, 4, 1),
      stat('good', 3, 5, 5),
    ],
  };
  const states = starStates(stats);

  it('maps topics to empty, unlit or lit with brightness by accuracy', () => {
    expect(stateOf(states, 'missing')).toEqual({ kind: 'empty' });
    expect(stateOf(states, 'new')).toEqual({ kind: 'unlit', verified: 3 });
    expect(stateOf(states, 'quiet')).toMatchObject({ kind: 'lit', brightness: 1, weak: false });
    expect(stateOf(states, 'weak')).toMatchObject({ kind: 'lit', brightness: 2, weak: true });
    expect(stateOf(states, 'good')).toMatchObject({ kind: 'lit', brightness: 4, accuracy: 1 });
    expect([0.49, 0.5, 0.79, 0.8].map(brightnessOf)).toEqual([2, 3, 3, 4]);
  });

  it('counts lit stars', () => {
    const layout = constellationLayout(INDEX);
    expect(litCount(layout.stars, states)).toBe(0);
    const stars = ['quiet', 'weak', 'new', 'x'].map((topicId) => ({
      topicId,
      label: topicId,
      subjectId: 'sa',
      x: 0,
      y: 0,
    }));
    expect(litCount(stars, states)).toBe(2);
  });
});

describe('current subject and concept of the day', () => {
  it('follows the latest answer in an active subject', () => {
    expect(activeSubjects(INDEX, ['pb', 'pa'])).toEqual(['sa', 'sb']);
    expect(currentSubject(INDEX, [], ['pb'])).toBe('sb');
    const events = [
      reviewEvent({ eventId: '1', cardId: 'b1-q0', ts: 10 }),
      reviewEvent({ eventId: '2', cardId: 'a2-q3', ts: 20 }),
      reviewEvent({ eventId: '3', cardId: 'retired', ts: 30 }),
    ];
    expect(currentSubject(INDEX, events, ['pa', 'pb'])).toBe('sa');
    // An inactive subject is skipped.
    expect(currentSubject(INDEX, events, ['pb'])).toBe('sb');
    expect(currentSubject(INDEX, events, [])).toBeUndefined();
  });

  it('rotates daily through active concepts with questions', () => {
    // Active pa concepts with questions, sorted: c1, c2, c4 (c5 has none).
    const picks = [0, 1, 2, 3, 4].map((d) => conceptOfTheDay(INDEX, ['pa'], d)?.id);
    expect(picks).toEqual(['c1', 'c2', 'c4', 'c1', 'c2']);
    expect(conceptOfTheDay(INDEX, ['pb'], 7)?.id).toBe('c3');
    expect(conceptOfTheDay(INDEX, [], 1)).toBeUndefined();
  });
});
