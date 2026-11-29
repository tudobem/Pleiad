import type { Theme } from '../../core/settings.ts';

/** localStorage key read by the inline script in index.html before the app loads. */
export const THEME_KEY = 'pleiad.theme';

/**
 * Browser-chrome colours per theme. They repeat --bg of src/ui/tokens.css,
 * because <meta name="theme-color"> cannot read CSS variables.
 */
const CHROME = { dark: '#0b1020', light: '#f7f2e7' } as const;

const LIGHT_QUERY = '(prefers-color-scheme: light)';
let unsubscribe: (() => void) | undefined;

function resolved(theme: Theme): 'dark' | 'light' {
  if (theme !== 'system') return theme;
  return window.matchMedia?.(LIGHT_QUERY).matches ? 'light' : 'dark';
}

function setMeta(name: string, content: string): void {
  document.querySelector(`meta[name="${name}"]`)?.setAttribute('content', content);
}

/** Show the theme (M16): tokens switch on data-theme; browser chrome follows. */
export function applyTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the next start may briefly show the dark background.
  }
  const root = document.documentElement;
  root.dataset.theme = theme;
  // The early background from index.html gives way to the token.
  root.style.background = 'var(--bg)';

  const paintChrome = () => {
    const mode = resolved(theme);
    setMeta('theme-color', CHROME[mode]);
    setMeta('color-scheme', mode);
  };
  unsubscribe?.();
  unsubscribe = undefined;
  if (theme === 'system' && window.matchMedia) {
    const media = window.matchMedia(LIGHT_QUERY);
    media.addEventListener('change', paintChrome);
    unsubscribe = () => media.removeEventListener('change', paintChrome);
  }
  paintChrome();
}
