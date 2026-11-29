import { useMemo } from 'preact/hooks';
import { buildStats } from '../core/analytics/stats.ts';
import { constellationLayout, type ConstellationLayout } from '../core/map/layout.ts';
import { starStates, type StarState } from '../core/map/stars.ts';
import type { LearningData } from './learning.ts';
import { useServices } from './services.ts';

export interface Sky {
  readonly layout: ConstellationLayout;
  readonly states: ReadonlyMap<string, StarState>;
}

/** Constellation layout and star states for the loaded data (log + index only). */
export function useSky(data: LearningData): Sky {
  const { clock } = useServices();
  const layout = useMemo(() => constellationLayout(data.index), [data.index]);
  const states = useMemo(
    () =>
      starStates(
        buildStats({
          index: data.index,
          cards: data.cards,
          scheduler: data.scheduler,
          now: clock.now(),
          events: data.events,
        }),
      ),
    // events is mutated in place during a session; its length marks a change.
    [data, data.events.length, clock],
  );
  return { layout, states };
}
