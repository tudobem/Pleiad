import type { MapLine, MapStar } from '../../../core/map/layout.ts';
import { stateOf, type StarState } from '../../../core/map/stars.ts';
import { href } from '../../router.ts';
import { t } from '../../strings.ts';
import './map.css';

/** Visual radius of a star by state, in map units. */
export function starRadius(state: StarState): number {
  if (state.kind === 'empty') return 7;
  if (state.kind === 'unlit') return 6;
  return [0, 8, 10, 12, 14][state.brightness] ?? 8;
}

/** Spoken description of a star (also the list view text). */
export function starText(label: string, state: StarState): string {
  switch (state.kind) {
    case 'empty':
      return t('map.starEmpty', { topic: label });
    case 'unlit':
      return t('map.starUnlit', { topic: label, verified: state.verified });
    case 'lit':
      return state.accuracy === null
        ? t('map.starQuiet', { topic: label, started: state.started, verified: state.verified })
        : t('map.starLit', {
            topic: label,
            percent: Math.round(state.accuracy * 100),
            started: state.started,
            verified: state.verified,
          });
  }
}

export function starClass(state: StarState): string {
  if (state.kind !== 'lit') return `sky-star sky-star--${state.kind}`;
  return `sky-star sky-star--lit sky-star--b${state.brightness}${state.weak ? ' sky-star--weak' : ''}`;
}

/** Where tapping a star goes: its topic in the Library (subject page, branch open). */
export function starHref(star: MapStar): string {
  return href('library', star.subjectId, star.branchId);
}

const shorten = (text: string, max = 30) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/**
 * Stars and lines of a constellation map, in map units (DESIGN 4.9). With
 * `links`, each star is a focusable link to its topic; `scale` keeps tap
 * targets at least 44 px and labels at a readable size.
 */
export function StarField({
  stars,
  lines,
  states,
  links,
  scale = 1,
  labels = false,
  grow = 1,
}: {
  stars: readonly MapStar[];
  lines: readonly MapLine[];
  states: ReadonlyMap<string, StarState>;
  links: boolean;
  scale?: number;
  labels?: boolean;
  /** Multiplies star sizes (the small Today hero needs bigger stars). */
  grow?: number;
}) {
  const at = new Map(stars.map((s) => [s.topicId, s]));
  const hit = 22 / scale;
  const font = 13 / scale;
  return (
    <>
      <g class="sky-lines">
        {lines.map((l) => {
          const a = at.get(l.from);
          const b = at.get(l.to);
          if (!a || !b) return null;
          return (
            <line
              key={`${l.kind}-${l.from}-${l.to}`}
              class={`sky-line sky-line--${l.kind}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              vector-effect="non-scaling-stroke"
            />
          );
        })}
      </g>
      {stars.map((s) => {
        const state = stateOf(states, s.topicId);
        const r = starRadius(state) * grow;
        const body = (
          <>
            {links ? <circle class="sky-hit" cx={s.x} cy={s.y} r={Math.max(r, hit)} /> : null}
            {state.kind === 'lit' && state.weak ? (
              <circle class="sky-ring" cx={s.x} cy={s.y} r={r + 6 * grow} />
            ) : null}
            <circle class={starClass(state)} cx={s.x} cy={s.y} r={r} />
            {labels ? (
              <text class="sky-label" x={s.x} y={s.y + r + font * 1.3} font-size={font}>
                {shorten(s.label)}
              </text>
            ) : null}
          </>
        );
        return links ? (
          <a
            key={s.topicId}
            href={starHref(s)}
            aria-label={starText(s.label, state)}
            class="sky-link"
          >
            {body}
          </a>
        ) : (
          <g key={s.topicId}>{body}</g>
        );
      })}
    </>
  );
}
