/** Outcome of handing a file to the user. */
export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Browser facts and actions the UI needs. Core declares the interface;
 * platform implements it (SPEC 3.2).
 */
import type { Theme } from './settings.ts';
import type { Speech } from './speech/speech.ts';

export interface Device {
  /** Share sheet where it accepts files (iOS: Save to Files), else a download. */
  saveFile(name: string, text: string): Promise<SaveResult>;
  /** Running as an installed app rather than in a browser tab (SPEC 18). */
  isStandalone(): boolean;
  /**
   * Answers this browser has seen before, from a marker kept outside the
   * database, to notice when the database was wiped (SPEC 19).
   */
  readUsage(): number;
  writeUsage(answers: number): void;
  reload(): void;
  /**
   * Call `listener` once a new app version is installed and waiting (now, if
   * it already is). Returns an unsubscribe function.
   */
  onUpdateReady(listener: () => void): () => void;
  /** Activate the waiting version and reload (SPEC 18: never mid-session). */
  applyUpdate(): void;
  /**
   * Show the colour theme (M16) and remember it outside the database, so the
   * next start paints the right background before the app loads.
   */
  applyTheme(theme: Theme): void;
  /** Read-aloud with on-device English voices (M17). */
  readonly speech: Speech;
}
