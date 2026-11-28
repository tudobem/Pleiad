import { useMemo, useState } from 'preact/hooks';
import { buildsOn, conceptLookup, conceptsOf } from '../../core/concepts/concepts.ts';
import type { IndexConcept } from '../../core/content/contentIndex.ts';
import type { Question } from '../../core/content/types.ts';
import type { SessionState } from '../../core/session/reducer.ts';
import type { SessionItem } from '../../core/session/session.ts';
import { oneMoreItem, relatedFor, type LearningData } from '../learning.ts';
import { useServices } from '../services.ts';
import { t } from '../strings.ts';
import { Button } from './Button.tsx';
import { Card } from './Card.tsx';
import { MathText } from './MathText.tsx';

/**
 * Related on the feedback screen (SPEC 10.2, 11 phase 1): the question's
 * concepts, what they build on (after a miss), related questions, and after
 * a miss "One more like this". Suggestions never change scheduling; an added
 * question is extra practice unless it is due today anyway.
 */
export function RelatedCard({
  question,
  correct,
  session,
  data,
  onInsert,
}: {
  question: Question;
  correct: boolean;
  session: SessionState;
  data: LearningData;
  onInsert: (item: SessionItem) => void;
}) {
  const services = useServices();
  const [open, setOpen] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  // Computed once per question, so adding one does not reshuffle the list.
  const { concepts, prereqs, related } = useMemo(() => {
    const lookup = conceptLookup(data.index);
    return {
      concepts: conceptsOf(question, lookup),
      prereqs: correct ? [] : buildsOn(question, data.index),
      related: relatedFor(data, session, question),
    };
  }, [question.id, correct]);

  const canAddMore = !correct && !session.placement && related.length > 0;
  if (concepts.length === 0 && prereqs.length === 0 && related.length === 0) return null;

  const add = () => {
    const first = related[0];
    if (!first || added) return;
    const item = oneMoreItem(services, data, first.id);
    if (!item) return;
    onInsert(item);
    setAdded(first.id);
  };

  const conceptButtons = (list: readonly IndexConcept[]) =>
    list.map((c) => (
      <button
        key={c.id}
        type="button"
        class="related__concept"
        aria-expanded={c.summary ? open === c.id : undefined}
        disabled={!c.summary}
        onClick={() => setOpen((o) => (o === c.id ? null : c.id))}
      >
        {c.label}
      </button>
    ));
  const summary = [...concepts, ...prereqs].find((c) => c.id === open)?.summary;

  return (
    <Card class="why related">
      <p class="screen__overline">{t('related.title')}</p>
      {concepts.length > 0 ? (
        <div class="related__group">
          <p class="related__label">{t('related.concepts')}</p>
          <div class="related__concepts">{conceptButtons(concepts)}</div>
        </div>
      ) : null}
      {prereqs.length > 0 ? (
        <div class="related__group">
          <p class="related__label">{t('related.buildsOn')}</p>
          <div class="related__concepts">{conceptButtons(prereqs)}</div>
        </div>
      ) : null}
      {summary ? <p class="related__summary">{summary}</p> : null}
      {related.length > 0 ? (
        <div class="related__group">
          <p class="related__label">{t('related.questions')}</p>
          <ul class="related__list">
            {related.map((q) => (
              <li key={q.id} class="related__item">
                <MathText text={q.prompt} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {canAddMore ? (
        added ? (
          <p class="related__added" role="status">
            {t('related.added')}
          </p>
        ) : (
          <Button variant="text" onClick={add}>
            {t('related.oneMore')}
          </Button>
        )
      ) : null}
    </Card>
  );
}
