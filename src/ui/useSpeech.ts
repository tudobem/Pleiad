import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../core/settings.ts';
import { SPEECH_RATES, type SpeechVoice } from '../core/speech/speech.ts';
import { useServices } from './services.ts';

export interface SpeechController {
  /** On-device English voices; read-aloud is offered only when there is one. */
  readonly voices: readonly SpeechVoice[];
  readonly available: boolean;
  readonly speaking: boolean;
  speak(chunks: readonly string[]): void;
  stop(): void;
}

/** Read-aloud (M17) with the voice and speed from Settings. Stops when unmounted. */
export function useSpeech(
  settings: Pick<Settings, 'speechVoice' | 'speechRate'>,
): SpeechController {
  const { speech } = useServices().device;
  const [voices, setVoices] = useState<readonly SpeechVoice[]>(() => speech.voices());
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const update = () => setVoices(speech.voices());
    update();
    const unsubscribe = speech.onVoicesChanged(update);
    return () => {
      unsubscribe();
      speech.stop();
    };
  }, [speech]);

  return {
    voices,
    available: voices.length > 0,
    speaking,
    speak: (chunks) => {
      if (chunks.length === 0) return;
      setSpeaking(true);
      speech.speak(chunks, {
        rate: SPEECH_RATES[settings.speechRate],
        ...(settings.speechVoice ? { voiceId: settings.speechVoice } : {}),
        onEnd: () => setSpeaking(false),
      });
    },
    stop: () => {
      speech.stop();
      setSpeaking(false);
    },
  };
}
