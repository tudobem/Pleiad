import type { Question } from '../core/content/types.ts';
import { clozeChips } from '../core/session/response.ts';
import { chunkSpeech, toSpeakable } from '../core/speech/speakable.ts';
import { answerKey } from './answerKey.ts';
import { formatNumber } from './format.ts';
import { t } from './strings.ts';
import { thinker } from './thinkers.ts';

const LETTERS = 'ABCDE';

/** End a spoken line with a full stop unless it already ends a sentence. */
const line = (text: string): string => {
  const s = toSpeakable(text, t('speech.blank'));
  return !s || /[.!?:]$/.test(s) ? s : `${s}.`;
};

const lettered = (texts: readonly string[]): string[] =>
  texts.map((text, i) =>
    line(t('speech.option', { letter: LETTERS[i] ?? String(i + 1), text: toSpeakable(text) })),
  );

const numbered = (texts: readonly string[]): string[] =>
  texts.map((text, i) => line(t('speech.option', { letter: i + 1, text: toSpeakable(text) })));

/** In the order shown: `layout[displayIndex]` is the original index. */
const shown = <T>(layout: readonly number[], list: readonly T[]): T[] =>
  layout.flatMap((original) => (list[original] === undefined ? [] : [list[original] as T]));

/** Lines read for a question before it is answered (M17), in the order shown. */
function questionLines(q: Question, layout: readonly number[]): string[] {
  const prompt = line(q.prompt);
  switch (q.type) {
    case 'mcq':
      return [prompt, ...lettered(shown(layout, q.options).map((o) => o.text))];
    case 'image':
      return q.mode === 'mcq'
        ? [prompt, ...lettered(shown(layout, q.options).map((o) => o.text))]
        : [prompt, line(t('image.tapHint'))];
    case 'attribution': {
      const ids = [q.thinker, ...q.options];
      return [prompt, ...lettered(shown(layout, ids).map((id) => thinker(id).name))];
    }
    case 'cloze':
      return [
        prompt,
        line(q.text),
        line(
          t('speech.list', {
            label: t('session.wordBank'),
            items: shown(layout, clozeChips(q)).join(', '),
          }),
        ),
      ];
    case 'match':
      return [
        prompt,
        line(
          t('speech.list', {
            label: t('session.matchLeft'),
            items: q.pairs.map((p) => p.left).join(', '),
          }),
        ),
        line(
          t('speech.list', {
            label: t('session.matchRight'),
            items: shown(layout, q.pairs)
              .map((p) => p.right)
              .join(', '),
          }),
        ),
      ];
    case 'order':
      return [prompt, line(t('session.orderHint')), ...numbered(shown(layout, q.items))];
    case 'timeline':
      return [
        prompt,
        line(t('timeline.hint')),
        ...numbered(shown(layout, q.events).map((e) => e.label)),
      ];
    case 'estimation':
      return q.bins
        ? [
            prompt,
            line(t('estimate.binHint')),
            ...numbered(
              q.bins.map(
                (b) =>
                  b.label ??
                  t('estimate.binRange', { min: formatNumber(b.min), max: formatNumber(b.max) }),
              ),
            ),
          ]
        : [prompt, line(t('estimate.sliderHint'))];
    case 'recall':
    case 'short':
      return [prompt];
  }
}

/** Speakable form of an answer-key line ("a → b", "[x]", "a / b"). */
const keyLine = (text: string): string =>
  line(
    text
      .replace(/\s*→\s*/g, ': ')
      .replace(/\[([^\]]*)\]/g, '$1')
      .replace(/ \/ /g, ` ${t('speech.or')} `),
  );

/** Lines read after answering: result, the right answer and Why (M17). */
function feedbackLines(q: Question, correct: boolean): string[] {
  const key = answerKey(q).map(keyLine);
  const result =
    q.type === 'recall' ? [] : [line(correct ? t('session.correct') : t('session.notQuite'))];
  return [
    ...result,
    line(q.type === 'recall' ? t('speech.answerIs') : t('speech.rightAnswer')),
    ...key,
    line(t('session.why')),
    line(q.explanation),
  ].filter(Boolean);
}

/** Speech chunks for the question screen. */
export function questionScript(q: Question, layout: readonly number[]): string[] {
  return chunkSpeech(questionLines(q, layout).filter(Boolean).join(' '));
}

/** Speech chunks for the feedback screen. */
export function feedbackScript(q: Question, correct: boolean): string[] {
  return chunkSpeech(feedbackLines(q, correct).join(' '));
}
