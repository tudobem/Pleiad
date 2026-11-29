import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ConstellationLayout } from '../../core/map/layout.ts';
import { stateOf } from '../../core/map/stars.ts';
import { Button } from '../components/Button.tsx';
import { Icon } from '../components/Icon.tsx';
import { Chip } from '../components/library/Chip.tsx';
import { StarField, starHref, starText } from '../components/map/StarMap.tsx';
import '../components/map/map.css';
import type { LearningData } from '../learning.ts';
import { navigate } from '../router.ts';
import { useSky, type Sky } from '../sky.ts';
import { t } from '../strings.ts';
import { useLearning } from '../useLearning.ts';
import './screens.css';

/** Zoom from which topic labels show. */
const LABEL_SCALE = 0.75;
const MAX_SCALE = 3;
/** Movement (px) after which a press is a drag, not a tap. */
const TAP_SLOP = 8;

interface View {
  readonly s: number;
  readonly tx: number;
  readonly ty: number;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function fit(box: Box, width: number, height: number): View {
  const s = Math.min(width / box.w, height / box.h) * 0.92;
  return { s, tx: width / 2 - (box.x + box.w / 2) * s, ty: height / 2 - (box.y + box.h / 2) * s };
}

function boxOf(layout: ConstellationLayout, subjectId?: string): Box {
  const cell = subjectId ? layout.subjects.find((c) => c.id === subjectId) : undefined;
  return cell
    ? { x: cell.x, y: cell.y, w: cell.size, h: cell.size }
    : { x: 0, y: 0, w: layout.width, h: layout.height };
}

function close(): void {
  if (window.history.length > 1) window.history.back();
  else navigate('library');
}

/** Constellation map (SPEC 11 phase 3, DESIGN 4.9): full screen, pan and zoom. */
export function MapScreen({ subjectId }: { subjectId?: string }) {
  const learning = useLearning();
  return (
    <main class="starmap">
      {learning.status === 'ready' ? (
        <MapBody data={learning.value.data} {...(subjectId ? { subjectId } : {})} />
      ) : (
        <>
          <MapTop />
          <p class="screen__muted starmap__loading" aria-live="polite">
            {t('common.loading')}
          </p>
        </>
      )}
    </main>
  );
}

function MapTop({ children }: { children?: ComponentChildren }) {
  return (
    <header class="starmap__top">
      <button type="button" class="session__close" aria-label={t('map.close')} onClick={close}>
        <Icon name="close" />
      </button>
      <h1 class="starmap__title">{t('map.title')}</h1>
      {children}
    </header>
  );
}

function MapBody({ data, subjectId }: { data: LearningData; subjectId?: string }) {
  const sky = useSky(data);
  const [list, setList] = useState(false);
  const [focus, setFocus] = useState<string | undefined>(subjectId);
  return (
    <>
      <MapTop>
        <Button variant="text" onClick={() => setList((l) => !l)} expanded={list}>
          {list ? t('map.showMap') : t('map.list')}
        </Button>
      </MapTop>
      <div class="chips starmap__subjects" role="group" aria-label={t('map.subjects')}>
        {sky.layout.subjects.map((s) => (
          <Chip key={s.id} pressed={focus === s.id} onClick={() => setFocus(s.id)}>
            {s.label}
          </Chip>
        ))}
      </div>
      {list ? (
        <MapList sky={sky} {...(focus ? { focus } : {})} />
      ) : (
        <MapCanvas sky={sky} {...(focus ? { focus } : {})} />
      )}
    </>
  );
}

/** The map as text: every topic with its state and a link (screen readers, keyboards). */
function MapList({ sky, focus }: { sky: Sky; focus?: string }) {
  const subjects = focus ? sky.layout.subjects.filter((s) => s.id === focus) : sky.layout.subjects;
  return (
    <div class="starmap__list">
      {subjects.map((subject) => (
        <section key={subject.id} class="stats__section" aria-labelledby={`map-${subject.id}`}>
          <h2 class="shelf__title" id={`map-${subject.id}`}>
            {subject.label}
          </h2>
          <ul class="starmap__rows">
            {sky.layout.stars
              .filter((s) => s.subjectId === subject.id)
              .map((s) => {
                const state = stateOf(sky.states, s.topicId);
                return (
                  <li key={s.topicId}>
                    <a class={`starmap__row starmap__row--${state.kind}`} href={starHref(s)}>
                      {starText(s.label, state)}
                    </a>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MapCanvas({ sky, focus }: { sky: Sky; focus?: string }) {
  const { layout, states } = sky;
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);
  viewRef.current = view;
  const moved = useRef(false);

  const all = useMemo(() => boxOf(layout), [layout]);
  const minScale = size ? fit(all, size.w, size.h).s * 0.6 : 0.05;

  // Track the canvas size.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit the chosen subject (or everything) when the size or the focus changes.
  useEffect(() => {
    if (size) setView(fit(boxOf(layout, focus), size.w, size.h));
  }, [size, focus, layout]);

  const clamp = (s: number) => Math.min(MAX_SCALE, Math.max(minScale, s));

  const zoomAt = (px: number, py: number, factor: number) => {
    const v = viewRef.current;
    if (!v) return;
    const s = clamp(v.s * factor);
    const k = s / v.s;
    setView({ s, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k });
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const r = ref.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };

  // Pointers of the gesture in progress (null between gestures).
  const gesture = useRef<Map<number, { x: number; y: number }> | null>(null);

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const start = local(e);
    if (gesture.current) {
      // A second finger joins the gesture (pinch).
      gesture.current.set(e.pointerId, start);
      return;
    }
    const pointers = new Map([[e.pointerId, start]]);
    gesture.current = pointers;
    moved.current = false;

    const move = (ev: PointerEvent) => {
      const prev = pointers.get(ev.pointerId);
      if (!prev) return;
      const p = local(ev);
      if (Math.hypot(p.x - start.x, p.y - start.y) > TAP_SLOP) moved.current = true;
      const v = viewRef.current;
      if (v && pointers.size === 1) {
        setView({ ...v, tx: v.tx + p.x - prev.x, ty: v.ty + p.y - prev.y });
      } else if (v) {
        const other = [...pointers.entries()].find(([id]) => id !== ev.pointerId)?.[1];
        if (other) {
          const before = Math.hypot(prev.x - other.x, prev.y - other.y);
          const after = Math.hypot(p.x - other.x, p.y - other.y);
          const mid0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
          const mid1 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
          const s = clamp(v.s * (before > 0 ? after / before : 1));
          const k = s / v.s;
          setView({ s, tx: mid1.x - (mid0.x - v.tx) * k, ty: mid1.y - (mid0.y - v.ty) * k });
          moved.current = true;
        }
      }
      pointers.set(ev.pointerId, p);
    };
    const up = (ev: PointerEvent) => {
      pointers.delete(ev.pointerId);
      if (pointers.size > 0) return;
      gesture.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  };

  // A drag must not follow the star link it started on.
  const onClickCapture = (e: MouseEvent) => {
    if (moved.current) {
      e.preventDefault();
      e.stopPropagation();
      moved.current = false;
    }
  };

  const centre = () => (size ? { x: size.w / 2, y: size.h / 2 } : { x: 0, y: 0 });
  const zoomBy = (factor: number) => {
    const c = centre();
    zoomAt(c.x, c.y, factor);
  };

  return (
    <div class="starmap__canvas" ref={ref}>
      {view ? (
        <svg
          class="starmap__svg"
          role="group"
          aria-label={t('map.label')}
          onPointerDown={onPointerDown}
          onWheel={onWheel}
          onClickCapture={onClickCapture}
        >
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.s})`}>
            {layout.subjects.map((c) => (
              <text
                key={c.id}
                class="sky-subject"
                x={c.x + c.size / 2}
                y={c.y + 24 / view.s}
                font-size={20 / view.s}
              >
                {c.label}
              </text>
            ))}
            <StarField
              stars={layout.stars}
              lines={layout.lines}
              states={states}
              links
              scale={view.s}
              labels={view.s >= LABEL_SCALE}
            />
          </g>
        </svg>
      ) : null}
      <p class="starmap__hint">{t('map.hint')}</p>
      <div class="starmap__controls">
        <button
          type="button"
          class="starmap__control"
          aria-label={t('map.zoomIn')}
          onClick={() => zoomBy(1.4)}
        >
          <Icon name="plus" />
        </button>
        <button
          type="button"
          class="starmap__control"
          aria-label={t('map.zoomOut')}
          onClick={() => zoomBy(1 / 1.4)}
        >
          <Icon name="minus" />
        </button>
        <button
          type="button"
          class="starmap__control"
          aria-label={t('map.fit')}
          onClick={() => size && setView(fit(boxOf(layout, focus), size.w, size.h))}
        >
          <Icon name="fit" />
        </button>
      </div>
    </div>
  );
}
