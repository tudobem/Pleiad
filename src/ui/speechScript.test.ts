import { describe, expect, it } from 'vitest';
import type { Question } from '../core/content/types.ts';
import { feedbackScript, questionScript } from './speechScript.ts';

const base = {
  id: 'x-0001',
  pack: 'x',
  topic: 'x',
  tier: 'foundational',
  tags: [],
  explanation: 'Because of *reasons*.',
  sources: [{ citation: 'A. (2000).' }],
  status: 'verified',
  created: '2026-01-01',
} as const;

const mcq: Question = {
  ...base,
  type: 'mcq',
  prompt: 'What does $\\Phi$ measure',
  options: [{ text: 'Integration' }, { text: 'Speed' }, { text: 'Mass' }],
  answer: 0,
};

const text = (chunks: string[]) => chunks.join(' ');

describe('questionScript', () => {
  it('reads the prompt and lettered options in the order shown', () => {
    expect(text(questionScript(mcq, [2, 0, 1]))).toBe(
      'What does Phi measure. A: Mass. B: Integration. C: Speed.',
    );
  });

  it('reads cloze gaps as blank and the word bank', () => {
    const q: Question = {
      ...base,
      type: 'cloze',
      prompt: 'Fill the gap.',
      text: 'I think, therefore I {{am}}.',
      bank: ['run'],
    };
    expect(text(questionScript(q, [1, 0]))).toBe(
      'Fill the gap. I think, therefore I blank. Word bank: run, am.',
    );
  });

  it('reads only the prompt for recall', () => {
    const q: Question = { ...base, type: 'recall', prompt: 'Name it?', answer_text: 'It' };
    expect(text(questionScript(q, []))).toBe('Name it?');
  });

  it('numbers order items as shown', () => {
    const q: Question = { ...base, type: 'order', prompt: 'Order these.', items: ['a', 'b'] };
    expect(text(questionScript(q, [1, 0]))).toBe(
      'Order these. Tap the items in the right order. Tap again to remove. 1: b. 2: a.',
    );
  });
});

describe('feedbackScript', () => {
  it('reads the result, the right answer and why, without sources', () => {
    expect(text(feedbackScript(mcq, false))).toBe(
      'Not quite. The answer is: Integration. Why. Because of reasons.',
    );
    expect(text(feedbackScript(mcq, true))).toMatch(/^Correct\./);
  });

  it('has no result word for recall and reads alternatives with "or"', () => {
    const recall: Question = { ...base, type: 'recall', prompt: 'P', answer_text: 'The answer' };
    expect(text(feedbackScript(recall, true))).toBe('Answer: The answer. Why. Because of reasons.');
    const short: Question = { ...base, type: 'short', prompt: 'P', answers: ['qualia', 'quale'] };
    expect(text(feedbackScript(short, true))).toContain('qualia or quale.');
  });
});
