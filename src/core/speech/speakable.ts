/**
 * Turn content text (Markdown plus inline LaTeX, SPEC 5.4) into plain text a
 * speech engine reads well, and split it into short chunks.
 */

const GREEK = [
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'zeta',
  'eta',
  'theta',
  'iota',
  'kappa',
  'lambda',
  'mu',
  'nu',
  'xi',
  'omicron',
  'pi',
  'rho',
  'sigma',
  'tau',
  'upsilon',
  'phi',
  'chi',
  'psi',
  'omega',
];

const SYMBOLS: Readonly<Record<string, string>> = {
  times: ' times ',
  cdot: ' times ',
  approx: ' approximately ',
  leq: ' less than or equal to ',
  geq: ' greater than or equal to ',
  neq: ' not equal to ',
  infty: ' infinity ',
  rightarrow: ' to ',
  to: ' to ',
  prime: ' prime',
};

/** Read inline LaTeX: "\Phi" -> "Phi", "d'" -> "d prime", "x^2" -> "x to the power 2". */
export function speakMath(tex: string): string {
  return tex
    .replace(/\\([A-Za-z]+)/g, (_match, name: string) => {
      if (GREEK.includes(name.toLowerCase())) return ` ${name} `;
      return SYMBOLS[name] ?? ' ';
    })
    .replace(/'/g, ' prime')
    .replace(/\^/g, ' to the power ')
    .replace(/_/g, ' sub ')
    .replace(/=/g, ' equals ')
    .replace(/[{}\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Plain speech for content text: Markdown links keep their label, emphasis and
 * code marks go, math is read as words, cloze gaps become "blank".
 */
export function toSpeakable(text: string, blank = 'blank'): string {
  return text
    .replace(/\{\{[^{}]*\}\}/g, ` ${blank} `)
    .replace(/\$([^$\n]+)\$/g, (_match, tex: string) => ` ${speakMath(tex)} `)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])[*_]([^*_\n]+)[*_](?=[^\w*]|$)/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:?!])/g, '$1')
    .trim();
}

/**
 * Split text into chunks of at most about `max` characters, at sentence ends
 * first, then at commas or spaces. Short utterances stop promptly and avoid
 * engines that cut off long ones.
 */
export function chunkSpeech(text: string, max = 200): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [];
  const chunks: string[] = [];
  for (const raw of sentences) {
    let s = raw.trim();
    while (s.length > max) {
      const head = s.slice(0, max);
      const cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '));
      const at = cut > max / 3 ? cut + 1 : head.lastIndexOf(' ') > 0 ? head.lastIndexOf(' ') : max;
      chunks.push(s.slice(0, at).trim());
      s = s.slice(at).trim();
    }
    if (s) chunks.push(s);
  }
  return chunks;
}
