import {AppState, Platform} from 'react-native';
import Speech, {VoiceProps} from '@mhpdev/react-native-speech';

// Select the package's public CommonJS entry, which Metro supports without
// adding a namespace-export transform to the app's Babel configuration.
const {Parser} = require('htmlparser2') as typeof import('htmlparser2');

// Approximate navigation only: native TTS does not expose an audio duration.
export const SPEECH_CHARACTERS_PER_SECOND = 13;

export function articleSpeechText(...fields: unknown[]): string {
  return fields
    .map(field => {
      if (typeof field !== 'string') return '';
      let text = '';
      let hidden = 0;
      const blocks = /^(p|div|br|li|h[1-6]|tr|td|th|section|blockquote|hr)$/;
      const excluded = /^(script|style|iframe|noscript)$/;
      const parser = new Parser(
        {
          onopentag(name) {
            if (excluded.test(name)) hidden++;
            if (!hidden && blocks.test(name)) text += '\n';
          },
          ontext(value) {
            if (!hidden) text += value;
          },
          onclosetag(name) {
            if (excluded.test(name)) hidden = Math.max(0, hidden - 1);
            if (!hidden && blocks.test(name)) text += '\n';
          },
        },
        {decodeEntities: true},
      );
      parser.end(field);
      return text
        .replace(/[\t \u00a0]+/g, ' ')
        .replace(/\s*\n\s*/g, '\n')
        .trim();
    })
    .filter(Boolean)
    .join('\n\n');
}

export function selectArticleVoice(
  voices: VoiceProps[],
  language: string,
  connected = true,
): VoiceProps | undefined {
  const normalize = (tag: string) => tag.toLowerCase().replace(/_/g, '-');
  const tag = normalize(language);
  const matching = voices.filter(
    v => {
      const availability = v as VoiceProps & {notInstalled?: boolean; requiresNetwork?: boolean};
      return !availability.notInstalled &&
        (connected || !(availability.requiresNetwork || /(?:^|[-_])network(?:$|[-_])/i.test(v.identifier))) &&
        normalize(v.language).split('-')[0] === tag.split('-')[0];
    },
  );
  // Prefer installed local voices, including while a connection is available.
  const installedLocal = matching.filter(v => (v as VoiceProps & {requiresNetwork?: boolean}).requiresNetwork === false);
  const local = installedLocal.length ? installedLocal : matching.filter(v =>
    /(?:^|[-_])local(?:$|[-_])/i.test(v.identifier),
  );
  const preferred = local.length ? local : matching;
  return preferred.find(v => normalize(v.language) === tag) ?? preferred[0];
}

let voiceCache: Promise<VoiceProps[]> | undefined;
let watchingVoiceChanges = false;

export function clearArticleVoiceCache(): void {
  voiceCache = undefined;
}

/** Share one device query across articles; settings changes require a fresh query. */
export function getArticleVoices(): Promise<VoiceProps[]> {
  if (!watchingVoiceChanges) {
    // This listener belongs to the app-wide cache, including between article screens.
    AppState.addEventListener('change', state => {
      if (state !== 'active') clearArticleVoiceCache();
    });
    watchingVoiceChanges = true;
  }
  if (!voiceCache) {
    const request = Speech.getAvailableVoices().catch(error => {
      if (voiceCache === request) clearArticleVoiceCache();
      throw error;
    });
    voiceCache = request;
  }
  return voiceCache;
}

export type SpeechState = {
  position: number;
  status: 'paused' | 'loading' | 'playing' | 'finished' | 'error';
  error?: 'voice' | 'engine';
};
// Speak short pieces so long articles stay below Android's input limit and
// pause/resume works on both platforms. Ignore events from cancelled utterances.
export class ArticleSpeech {
  private generation = 0;
  private utterance?: string;
  private start = 0;
  private end = 0;
  private voice?: VoiceProps;
  private disposed = false;
  private subscriptions: {remove(): void}[];
  state: SpeechState = {position: 0, status: 'paused'};

  constructor(
    private text: string,
    private language: string,
    private changed: (state: SpeechState) => void,
    private connected = true,
  ) {
    this.subscriptions = [
      Speech.onProgress(event => {
        if (event.id !== this.utterance) return;
        const location = event.location;
        this.update({position: Math.min(this.end, this.start + location)});
      }),
      Speech.onFinish(event => {
        if (event.id !== this.utterance) return;
        this.utterance = undefined;
        if (this.end >= this.text.length)
          this.update({position: this.text.length, status: 'finished'});
        else void this.play(this.end);
      }),
      Speech.onStopped(event => {
        if (event.id === this.utterance) this.pause();
      }),
      Speech.onError(event => {
        if (event.id === this.utterance) {
          this.utterance = undefined;
          this.update({status: 'error', error: 'engine'});
        }
      }),
    ];
  }

  private update(change: Partial<SpeechState>) {
    if (this.disposed) return;
    this.state = {...this.state, ...change};
    this.changed(this.state);
  }

  async play(position = this.state.position): Promise<void> {
    if (this.disposed || !this.text) return;
    const generation = ++this.generation;
    this.utterance = undefined;
    this.update({status: 'loading', error: undefined});
    try {
      await Speech.stop();
      if (!this.voice) {
        const voice = selectArticleVoice(
          await getArticleVoices(),
          this.language,
          this.connected,
        );
        if (generation !== this.generation) return;
        if (!voice) {
          this.update({status: 'error', error: 'voice'});
          return;
        }
        this.voice = voice;
      }
      if (generation !== this.generation) return;
      this.start = Math.max(0, Math.min(position, this.text.length));
      if (this.start >= this.text.length) {
        this.update({position: this.text.length, status: 'finished'});
        return;
      }
      const remaining = this.text.slice(this.start);
      let size = Math.min(240, Speech.maxInputLength, remaining.length);
      // End at a word boundary; never split a surrogate pair.
      if (size < remaining.length) {
        const boundary = remaining.slice(0, size).search(/\s+\S*$/u);
        if (boundary > 0) size = boundary + 1;
        else if (/[\uD800-\uDBFF]/.test(remaining[size - 1])) size--;
      }
      this.end = this.start + size;
      const id = await Speech.speak(this.text.slice(this.start, this.end), {
        language: this.voice.language,
        voice: this.voice.identifier,
        rate: Platform.OS === 'android' ? 1 : 0.5,
        silentMode: 'ignore',
      });
      if (generation !== this.generation) return;
      this.utterance = String(id);
      this.update({position: this.start, status: 'playing'});
    } catch {
      if (generation === this.generation)
        this.update({status: 'error', error: 'engine'});
    }
  }

  pause(): void {
    ++this.generation;
    this.utterance = undefined;
    this.update({status: 'paused'});
    void Speech.stop().catch(() => {});
  }

  skip(seconds: number): void {
    const position = Math.max(
      0,
      Math.min(
        this.text.length,
        this.state.position + seconds * SPEECH_CHARACTERS_PER_SECOND,
      ),
    );
    // Start from a word boundary when navigating through prose.
    const nextSpace = this.text.slice(position).search(/\s/u);
    const target =
      nextSpace >= 0 && position > 0 ? position + nextSpace + 1 : position;
    if (this.state.status === 'playing' || this.state.status === 'loading')
      void this.play(target);
    else this.update({position: target, status: 'paused'});
  }

  dispose(): void {
    this.pause();
    this.disposed = true;
    this.subscriptions.forEach(subscription => subscription.remove());
  }
}
