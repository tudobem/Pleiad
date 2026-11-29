import { useMemo, useState } from 'preact/hooks';
import { conceptLookup, topicPlaces } from '../../core/concepts/concepts.ts';
import type { ContentIndex, IndexConcept } from '../../core/content/contentIndex.ts';
import { conceptOfTheDay } from '../../core/map/stars.ts';
import { learningDay } from '../../core/scheduler/day.ts';
import type { LearningData } from '../learning.ts';
import { href } from '../router.ts';
import { useServices } from '../services.ts';
import { t, type StringId } from '../strings.ts';
import { Button } from './Button.tsx';
import { Card } from './Card.tsx';

interface Neighbours {
  readonly label: StringId;
  readonly concepts: readonly IndexConcept[];
}

/** The concept's links, grouped by how they relate to it. */
function neighbours(index: ContentIndex, concept: IndexConcept): Neighbours[] {
  const lookup = conceptLookup(index);
  const groups: Record<'buildsOn' | 'leadsTo' | 'related' | 'contrasts' | 'partOf', string[]> = {
    buildsOn: [],
    leadsTo: [],
    related: [],
    contrasts: [],
    partOf: [],
  };
  for (const e of index.conceptEdges ?? []) {
    if (e.from !== concept.id && e.to !== concept.id) continue;
    const other = e.from === concept.id ? e.to : e.from;
    if (e.relation === 'prerequisite') {
      (e.to === concept.id ? groups.buildsOn : groups.leadsTo).push(other);
    } else if (e.relation === 'related') groups.related.push(other);
    else if (e.relation === 'contrasts_with') groups.contrasts.push(other);
    else groups.partOf.push(other);
  }
  const resolve = (ids: string[]) =>
    ids.flatMap((id) => {
      const c = lookup.get(id);
      return c ? [c] : [];
    });
  return (
    [
      ['cotd.buildsOn', groups.buildsOn],
      ['cotd.leadsTo', groups.leadsTo],
      ['cotd.related', groups.related],
      ['cotd.contrasts', groups.contrasts],
      ['cotd.partOf', groups.partOf],
    ] as const
  )
    .map(([label, ids]) => ({ label, concepts: resolve(ids) }))
    .filter((g) => g.concepts.length > 0);
}

/**
 * Concept of the day (SPEC 10.4): one concept of the active subjects per
 * learning day, with its summary, its links and a way into its topic.
 */
export function ConceptOfTheDay({ data }: { data: LearningData }) {
  const { clock } = useServices();
  const now = clock.now();
  const day = learningDay(now, clock.utcOffsetMinutes(now));
  const concept = useMemo(
    () => conceptOfTheDay(data.index, data.activePacks, day),
    [data.index, data.activePacks, day],
  );
  const [open, setOpen] = useState(false);
  if (!concept) return null;
  const place = concept.topic ? topicPlaces(data.index).get(concept.topic) : undefined;
  const links = open ? neighbours(data.index, concept) : [];
  return (
    <Card class="cotd">
      <p class="screen__overline">{t('cotd.title')}</p>
      <h2 class="cotd__label">{concept.label}</h2>
      {concept.summary ? <p class="cotd__summary">{concept.summary}</p> : null}
      {open ? (
        <div class="cotd__more">
          {links.map((g) => (
            <p key={g.label} class="cotd__links">
              <span class="cotd__links-label">{t(g.label)}:</span>{' '}
              {g.concepts.map((c) => c.label).join(' · ')}
            </p>
          ))}
          <p class="cotd__links">{t('cotd.questions', { n: concept.questionIds.length })}</p>
          {place ? (
            <a class="concepts__topic" href={href('library', place.subjectId, place.branchId)}>
              {t('cotd.openTopic')}
            </a>
          ) : null}
        </div>
      ) : null}
      <Button variant="text" onClick={() => setOpen((o) => !o)} expanded={open}>
        {open ? t('cotd.less') : t('cotd.more')}
      </Button>
    </Card>
  );
}
