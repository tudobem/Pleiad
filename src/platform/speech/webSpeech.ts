import { silentSpeech, type Speech, type SpeechVoice } from '../../core/speech/speech.ts';

/**
 * Speech through the browser's Web Speech API (M17), limited to on-device
 * English voices (`localService`), so no text ever leaves the device.
 */
export function createWebSpeech(): Speech {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return silentSpeech;

  const local = (): SpeechSynthesisVoice[] =>
    synth.getVoices().filter((v) => v.localService && /^en\b/i.test(v.lang.replace('_', '-')));

  const defaultVoice = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined =>
    voices.find((v) => v.default) ??
    voices.find((v) => /^en-US$/i.test(v.lang)) ??
    voices.find((v) => /^en-GB$/i.test(v.lang)) ??
    voices[0];

  // iOS only speaks after speech was started by a tap. Start a silent
  // utterance on the first tap anywhere, so automatic reading works later.
  const unlock = () => {
    const voice = defaultVoice(local());
    if (!voice) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.voice = voice;
    u.volume = 0;
    synth.speak(u);
    document.removeEventListener('click', unlock, true);
  };
  document.addEventListener('click', unlock, true);

  // Each speak() gets a token, so callbacks of a stopped run are ignored.
  let run = 0;

  // Some engines drop end events of utterances nothing references any more.
  let held: SpeechSynthesisUtterance[] = [];

  const stop = () => {
    run += 1;
    held = [];
    synth.cancel();
  };

  return {
    voices: (): SpeechVoice[] =>
      local().map((v) => ({ id: v.voiceURI, name: v.name, lang: v.lang })),
    onVoicesChanged: (listener) => {
      synth.addEventListener('voiceschanged', listener);
      return () => synth.removeEventListener('voiceschanged', listener);
    },
    speak: (chunks, { voiceId, rate, onEnd }) => {
      stop();
      const mine = run;
      const voices = local();
      const voice = voices.find((v) => v.voiceURI === voiceId) ?? defaultVoice(voices);
      let ended = false;
      const finish = () => {
        if (ended) return;
        ended = true;
        onEnd?.();
      };
      if (!voice || chunks.length === 0) {
        finish();
        return;
      }
      chunks.forEach((text, i) => {
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = rate;
        const last = i === chunks.length - 1;
        u.onend = () => {
          if (last && run === mine) finish();
        };
        u.onerror = () => {
          if (run === mine) finish();
        };
        held.push(u);
        synth.speak(u);
      });
    },
    stop,
  };
}
