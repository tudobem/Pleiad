import { litCount } from '../../../core/map/stars.ts';
import { href } from '../../router.ts';
import type { Sky } from '../../sky.ts';
import { t } from '../../strings.ts';
import { StarField } from './StarMap.tsx';

const PAD = 40;

/**
 * Today hero (DESIGN 4.1): the current subject's constellation, lit by the
 * user's answers. The whole hero opens the map centred on that subject.
 */
export function HeroSky({ sky, subjectId }: { sky: Sky; subjectId: string }) {
  const subject = sky.layout.subjects.find((s) => s.id === subjectId);
  const stars = sky.layout.stars.filter((s) => s.subjectId === subjectId);
  if (!subject || stars.length === 0) return null;
  const ids = new Set(stars.map((s) => s.topicId));
  const lines = sky.layout.lines.filter((l) => ids.has(l.from) && ids.has(l.to));
  const xs = stars.map((s) => s.x);
  const ys = stars.map((s) => s.y);
  const minX = Math.min(...xs) - PAD;
  const minY = Math.min(...ys) - PAD;
  const w = Math.max(...xs) + PAD - minX;
  const h = Math.max(...ys) + PAD - minY;
  const lit = litCount(stars, sky.states);
  const caption = t('today.heroCaption', { subject: subject.label, lit, total: stars.length });
  return (
    <a
      class="hero-sky"
      href={href('map', subjectId)}
      aria-label={t('today.heroLabel', { subject: subject.label, lit, total: stars.length })}
    >
      <svg class="hero-sky__svg" viewBox={`${minX} ${minY} ${w} ${h}`} aria-hidden="true">
        <StarField stars={stars} lines={lines} states={sky.states} links={false} grow={2.2} />
      </svg>
      <span class="hero-sky__caption">{caption}</span>
    </a>
  );
}
