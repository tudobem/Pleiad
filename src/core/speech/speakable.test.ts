import { describe, expect, it } from 'vitest';
import { chunkSpeech, speakMath, toSpeakable } from './speakable.ts';

describe('speakMath', () => {
  it('reads Greek letters, primes, powers and subscripts', () => {
    expect(speakMath('\\Phi')).toBe('Phi');
    expect(speakMath("d'")).toBe('d prime');
    expect(speakMath('x^2')).toBe('x to the power 2');
    expect(speakMath('\\Phi_{max}')).toBe('Phi sub max');
    expect(speakMath('a \\approx b')).toBe('a approximately b');
  });
});

describe('toSpeakable', () => {
  it('reads inline math as words', () => {
    expect(toSpeakable('What does $\\Phi$ measure?')).toBe('What does Phi measure?');
    expect(toSpeakable("Sensitivity $d'$ is high.")).toBe('Sensitivity d prime is high.');
  });

  it('drops Markdown marks and keeps link labels', () => {
    expect(toSpeakable('Who wrote *Meditations*?')).toBe('Who wrote Meditations?');
    expect(toSpeakable('A **bold** and `code` and [label](https://x.org).')).toBe(
      'A bold and code and label.',
    );
    expect(toSpeakable('snake_case_name stays')).toBe('snake_case_name stays');
  });

  it('reads cloze gaps as blank', () => {
    expect(toSpeakable('The {{cogito}} is {{certain}}.')).toBe('The blank is blank.');
    expect(toSpeakable('A {{x}}.', 'gap')).toBe('A gap.');
  });
});

describe('chunkSpeech', () => {
  it('splits at sentence ends', () => {
    expect(chunkSpeech('One. Two? Three!')).toEqual(['One.', 'Two?', 'Three!']);
  });

  it('splits long sentences at commas or spaces under the limit', () => {
    const long = `${'word '.repeat(30)}, ${'more '.repeat(30)}end`;
    const chunks = chunkSpeech(long, 100);
    expect(chunks.every((c) => c.length <= 100)).toBe(true);
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toBe(long.replace(/\s+/g, ' ').trim());
  });

  it('returns nothing for empty text', () => {
    expect(chunkSpeech('  ')).toEqual([]);
  });
});
