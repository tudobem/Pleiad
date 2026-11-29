/**
 * Read-aloud (M17, SPEC 17): on-device speech, English only. Core declares
 * the interface; platform implements it with Web Speech. Speech never logs
 * events and never touches scheduling.
 */
export interface SpeechVoice {
  /** Stable ID (the browser's voiceURI). */
  readonly id: string;
  readonly name: string;
  readonly lang: string;
}

export interface SpeakOptions {
  /** Voice ID; unset or unknown uses the device default English voice. */
  readonly voiceId?: string;
  /** Speaking rate, 1 is normal. */
  readonly rate: number;
  /** Called once when the last chunk ends or speech fails; not after stop() or a new speak(). */
  readonly onEnd?: () => void;
}

export interface Speech {
  /** On-device English voices only; empty when there are none (or not yet loaded). */
  voices(): SpeechVoice[];
  /** Voices often load late; called whenever the list may have changed. Returns unsubscribe. */
  onVoicesChanged(listener: () => void): () => void;
  /** Stop anything playing, then speak the chunks in order. */
  speak(chunks: readonly string[], options: SpeakOptions): void;
  stop(): void;
}

export const SPEECH_RATES = { slower: 0.8, normal: 1, faster: 1.2 } as const;
export type SpeechRate = keyof typeof SPEECH_RATES;
export const SPEECH_RATE_IDS = Object.keys(SPEECH_RATES) as SpeechRate[];

/** A Speech that has no voices and does nothing (no Web Speech, tests). */
export const silentSpeech: Speech = {
  voices: () => [],
  onVoicesChanged: () => () => undefined,
  speak: (_chunks, options) => options.onEnd?.(),
  stop: () => undefined,
};
