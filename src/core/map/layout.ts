import type { ContentIndex, IndexTreeNode } from '../content/contentIndex.ts';
import { compareStrings } from '../content/normalize.ts';

/**
 * Constellation layout (SPEC 11 phase 3, DESIGN 4.9). Positions come from
 * the taxonomy alone, so a new pack gets a constellation without code
 * changes. Fully deterministic: jitter comes from a hash of IDs, never from
 * randomness.
 */

/** Side of one subject's square cell, in map units. */
export const CELL = 1000;
/** Gap between subject cells. */
export const CELL_GAP = 200;
/** Radius of a branch's first topic, and of the outermost one. */
const INNER = 130;
const OUTER = 430;
/** How far an arm curls per step, in radians. */
const CURL = 0.11;
/** Largest jitter, in map units. */
const JITTER = 8;

export interface MapSubject {
  readonly id: string;
  readonly label: string;
  /** Top-left corner of the subject's cell. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface MapStar {
  readonly topicId: string;
  readonly label: string;
  readonly subjectId: string;
  readonly branchId?: string;
  readonly x: number;
  readonly y: number;
}

export interface MapLine {
  readonly from: string;
  readonly to: string;
  /** `figure`: consecutive topics of a branch; `prerequisite`: from concept edges. */
  readonly kind: 'figure' | 'prerequisite';
}

export interface ConstellationLayout {
  readonly subjects: readonly MapSubject[];
  readonly stars: readonly MapStar[];
  readonly lines: readonly MapLine[];
  readonly width: number;
  readonly height: number;
}

/** FNV-1a string hash mapped to [0, 1). */
export function unitHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0x100000000;
}

function subjectsOf(index: ContentIndex): IndexTreeNode[] {
  const out: IndexTreeNode[] = [];
  const visit = (node: IndexTreeNode): void => {
    if (node.kind === 'subject') {
      out.push(node);
      return;
    }
    node.children.forEach(visit);
  };
  index.tree.forEach(visit);
  return out;
}

/** Arms of a subject: one per branch with topics, plus one for topics directly under it. */
function armsOf(subject: IndexTreeNode): { branchId?: string; topics: IndexTreeNode[] }[] {
  const arms: { branchId?: string; topics: IndexTreeNode[] }[] = [];
  const loose = subject.children.filter((c) => c.kind === 'topic');
  for (const child of subject.children) {
    if (child.kind !== 'branch') continue;
    const topics: IndexTreeNode[] = [];
    const visit = (n: IndexTreeNode): void => {
      if (n.kind === 'topic') topics.push(n);
      else n.children.forEach(visit);
    };
    child.children.forEach(visit);
    if (topics.length > 0) arms.push({ branchId: child.id, topics });
  }
  if (loose.length > 0) arms.push({ topics: loose });
  return arms;
}

export function constellationLayout(index: ContentIndex): ConstellationLayout {
  const subjects: MapSubject[] = [];
  const stars: MapStar[] = [];
  const lines: MapLine[] = [];
  const subjectOfTopic = new Map<string, string>();
  const armOfTopic = new Map<string, string>();

  subjectsOf(index).forEach((subject, s) => {
    const x0 = s * (CELL + CELL_GAP);
    subjects.push({ id: subject.id, label: subject.label, x: x0, y: 0, size: CELL });
    const cx = x0 + CELL / 2;
    const cy = CELL / 2;
    const arms = armsOf(subject);
    const start = unitHash(subject.id) * Math.PI * 2;
    arms.forEach((arm, a) => {
      const base = start + (a * Math.PI * 2) / arms.length;
      const n = arm.topics.length;
      const step = n > 1 ? (OUTER - INNER) / (n - 1) : 0;
      let previous: string | undefined;
      arm.topics.forEach((topic, k) => {
        const r = INNER + k * step;
        const angle = base + k * CURL;
        const jx = (unitHash(`${topic.id}:x`) - 0.5) * 2 * JITTER;
        const jy = (unitHash(`${topic.id}:y`) - 0.5) * 2 * JITTER;
        stars.push({
          topicId: topic.id,
          label: topic.label,
          subjectId: subject.id,
          ...(arm.branchId ? { branchId: arm.branchId } : {}),
          x: Math.round(cx + Math.cos(angle) * r + jx),
          y: Math.round(cy + Math.sin(angle) * r + jy),
        });
        subjectOfTopic.set(topic.id, subject.id);
        armOfTopic.set(topic.id, `${subject.id}#${a}`);
        if (previous) lines.push({ from: previous, to: topic.id, kind: 'figure' });
        previous = topic.id;
      });
    });
  });

  // Prerequisite lines between topics on different arms of one subject, from concept edges.
  const topicOfConcept = new Map((index.concepts ?? []).map((c) => [c.id, c.topic]));
  const seen = new Set(lines.map((l) => [l.from, l.to].sort(compareStrings).join('|')));
  for (const e of index.conceptEdges ?? []) {
    if (e.relation !== 'prerequisite') continue;
    const from = topicOfConcept.get(e.from);
    const to = topicOfConcept.get(e.to);
    if (!from || !to || from === to) continue;
    const subject = subjectOfTopic.get(from);
    if (!subject || subject !== subjectOfTopic.get(to)) continue;
    // Within one arm the figure line already joins them; a second line only clutters.
    if (armOfTopic.get(from) === armOfTopic.get(to)) continue;
    const key = [from, to].sort(compareStrings).join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push({ from, to, kind: 'prerequisite' });
  }

  const count = subjects.length;
  return {
    subjects,
    stars,
    lines,
    width: count > 0 ? count * CELL + (count - 1) * CELL_GAP : CELL,
    height: CELL,
  };
}
