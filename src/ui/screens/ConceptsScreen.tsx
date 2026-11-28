import { useMemo, useState } from 'preact/hooks';
import {
  conceptStats,
  groupBySubject,
  topicPlaces,
  type ConceptStat,
  type TopicPlace,
} from '../../core/concepts/concepts.ts';
import { Button } from '../components/Button.tsx';
import { Icon } from '../components/Icon.tsx';
import '../components/stats/stats.css';
import type { LearningData } from '../learning.ts';
import { href } from '../router.ts';
import { useServices } from '../services.ts';
import { t } from '../strings.ts';
import { useLearning } from '../useLearning.ts';
import './screens.css';

const pct = (x: number) => Math.round(x * 100);

/** Concept mastery (SPEC 11 phase 2): accuracy per concept, weakest first. */
export function ConceptsScreen() {
  const learning = useLearning();
  return (
    <main class="screen concepts">
      <a class="back-link" href={href('stats')}>
        <Icon name="back" size={20} />
        {t('rewards.back')}
      </a>
      <h1 class="screen__title">{t('concepts.title')}</h1>
      {learning.status === 'ready' ? (
        <ConceptsBody data={learning.value.data} />
      ) : (
        <p class="screen__muted" aria-live="polite">
          {t('common.loading')}
        </p>
      )}
    </main>
  );
}

function ConceptsBody({ data }: { data: LearningData }) {
  const { clock } = useServices();
  const groups = useMemo(() => {
    const stats = conceptStats({
      index: data.index,
      cards: data.cards,
      scheduler: data.scheduler,
      now: clock.now(),
      events: data.events,
    });
    return groupBySubject(stats, data.index);
  }, [data, clock]);
  const places = useMemo(() => topicPlaces(data.index), [data.index]);
  const [open, setOpen] = useState<string | null>(null);

  if (groups.length === 0) return <p class="screen__muted">{t('concepts.none')}</p>;
  return (
    <>
      <p class="screen__muted stats__hint">{t('concepts.intro')}</p>
      <div class="concepts__columns">
        {groups.map((g) => (
          <section key={g.pack} class="stats__section" aria-labelledby={`concepts-${g.pack}`}>
            <h2 class="shelf__title" id={`concepts-${g.pack}`}>
              {g.label}
            </h2>
            <ConceptList
              stats={g.concepts.filter((c) => c.accuracy.answered > 0)}
              places={places}
              open={open}
              setOpen={setOpen}
            />
            {g.concepts.some((c) => c.accuracy.answered === 0) ? (
              <QuietConcepts
                stats={g.concepts.filter((c) => c.accuracy.answered === 0)}
                places={places}
                open={open}
                setOpen={setOpen}
              />
            ) : null}
          </section>
        ))}
      </div>
    </>
  );
}

interface ListProps {
  stats: readonly ConceptStat[];
  places: ReadonlyMap<string, TopicPlace>;
  open: string | null;
  setOpen: (f: (o: string | null) => string | null) => void;
}

function ConceptList({ stats, places, open, setOpen }: ListProps) {
  if (stats.length === 0) return null;
  return (
    <ul class="stat-list">
      {stats.map((c) => (
        <ConceptRow
          key={c.concept.id}
          stat={c}
          place={c.concept.topic ? places.get(c.concept.topic) : undefined}
          open={open === c.concept.id}
          onToggle={() => setOpen((o) => (o === c.concept.id ? null : c.concept.id))}
        />
      ))}
    </ul>
  );
}

/** Concepts without recent answers, folded away so the list stays scannable. */
function QuietConcepts(props: ListProps) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <Button variant="text" onClick={() => setShown((x) => !x)} expanded={shown}>
        {t(shown ? 'concepts.hideQuiet' : 'concepts.showQuiet', { n: props.stats.length })}
      </Button>
      {shown ? <ConceptList {...props} /> : null}
    </>
  );
}

function ConceptRow({
  stat,
  place,
  open,
  onToggle,
}: {
  stat: ConceptStat;
  place: TopicPlace | undefined;
  open: boolean;
  onToggle: () => void;
}) {
  const share = stat.accuracy.share;
  const valueText =
    share === null ? t('stats.noRecent') : t('stats.topicValue', { percent: pct(share) });
  const detail = t('concepts.detail', {
    n: stat.accuracy.answered,
    started: stat.started,
    verified: stat.verified,
  });
  const id = `concept-${stat.concept.id}`;
  return (
    <li>
      <button
        type="button"
        class={`stat-bar stat-bar--button${stat.weak ? ' stat-bar--weak' : ''}`}
        aria-expanded={open}
        aria-controls={id}
        aria-label={t('stats.topicLabel', { topic: stat.concept.label, value: valueText, detail })}
        onClick={onToggle}
      >
        <span class="stat-bar__line">
          <span class="stat-bar__label">{stat.concept.label}</span>
          <span class="stat-bar__value">{valueText}</span>
        </span>
        <span class="stat-bar__track" aria-hidden="true">
          <span class="stat-bar__fill" style={{ width: `${pct(share ?? 0)}%` }} />
        </span>
        <span class="stat-bar__caption">{detail}</span>
      </button>
      {open ? (
        <div class="concepts__detail" id={id}>
          {stat.concept.summary ? <p class="concepts__summary">{stat.concept.summary}</p> : null}
          {place ? (
            <a class="concepts__topic" href={href('library', place.subjectId, place.branchId)}>
              {t('concepts.openTopic')}
            </a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
