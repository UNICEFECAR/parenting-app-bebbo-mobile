import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import ArticleSpeechPlayer from '../../components/ArticleSpeechPlayer';
import Speech, {VoiceProps} from '@mhpdev/react-native-speech';
import {AppState, AppStateStatus, Platform} from 'react-native';
import {
  ArticleSpeech,
  articleSpeechText,
  selectArticleVoice,
  SpeechState,
  clearArticleVoiceCache,
} from '../../services/articleSpeech';

jest.mock('react-i18next', () => ({useTranslation: () => ({t: (key: string) => key === 'articleSpeechPlay' ? require('../../instances/bebbo/assets/locale/en').default.translation.articleSpeechPlay : key})}));
jest.mock('react-native-svg', () => {
  const View = require('react-native').View;
  return {__esModule: true, default: View, G: View, Path: View, Rect: View, Text: View};
});

let mockConnected = true;
let mockReachable: boolean | null = null;
jest.mock('../../customHooks/useNetInfoHook', () => () => ({isConnected: mockConnected, netValue: {isReachable: mockReachable}}));

const mockListeners: Record<string, (event: any) => void> = {};
let mockId = 0;
jest.mock('@mhpdev/react-native-speech', () => {
  const subscribe = (name: string) =>
    jest.fn((handler: (event: any) => void) => {
      mockListeners[name] = handler;
      return {remove: jest.fn()};
    });
  return {
    __esModule: true,
    default: {
      maxInputLength: 4000,
      getAvailableVoices: jest.fn(async () => [
        {identifier: 'offline', language: 'en-US'},
      ]),
      stop: jest.fn(async () => undefined),
      speak: jest.fn(async () => String(++mockId)),
      onProgress: subscribe('onProgress'),
      onFinish: subscribe('onFinish'),
      onStopped: subscribe('onStopped'),
      onError: subscribe('onError'),
    },
  };
});

let reader: ArticleSpeech;
let state: SpeechState;
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const listeners = new Set<(state: AppStateStatus) => void>();
let appStateSpy: jest.SpyInstance;
beforeAll(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  appStateSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener);
    return {remove: () => {listeners.delete(listener);}};
  });
});
afterAll(() => appStateSpy.mockRestore());

describe('Speech synthesis and controls', () => {
  beforeEach(() => {
    clearArticleVoiceCache();
    mockConnected = true; mockReachable = null;
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.clearAllMocks();
    (Speech.getAvailableVoices as jest.Mock).mockResolvedValue([
      {identifier: 'offline', language: 'en-US'},
    ]);
  });
  afterEach(() => reader?.dispose());

  test('reads title, summary and HTML body in order, decoding entities and excluding embedded code', () => {
    expect(
      articleSpeechText(
        'A &amp; B',
        '<p>Summary&nbsp;here.</p>',
        '<p>Hello <b>world</b>.</p><ul><li>First</li><li>Second &#x1F600;</li></ul><script>bad()</script><style>css</style><iframe>video</iframe><img src="photo.jpg">',
      ),
    ).toBe('A & B\n\nSummary here.\n\nHello world.\nFirst\nSecond 😀');
    expect(articleSpeechText(null, undefined, 42)).toBe('');
  });

  test('selects the article language and prefers local-labelled device voices', () => {
    const voices: VoiceProps[] = [
      {identifier: 'bn-bd-network', language: 'bn-BD'},
      {identifier: 'bn-in-local', language: 'bn-IN'},
      {identifier: 'en-us-local', language: 'en-US'},
    ].map(voice => ({name: '', quality: 'Default', ...voice}));
    expect(selectArticleVoice(voices, 'bn-BD')?.identifier).toBe('bn-in-local');
    expect(selectArticleVoice(voices, 'fr')).toBeUndefined();
    expect(
      selectArticleVoice(
        [
          {
            identifier: 'apple',
            name: 'Voice',
            quality: 'Default',
            language: 'bn-BD',
          },
        ],
        'bn-BD',
      )?.identifier,
    ).toBe('apple');
  });

  test('reads a long article completely through bounded utterances', async () => {
    const text = 'A long article sentence. '.repeat(500);
    reader = new ArticleSpeech(text, 'en', value => {
      state = value;
    });
    await reader.play();
    let count = 0;
    while (state.status !== 'finished' && count++ < 100) {
      mockListeners.onFinish({id: String(mockId)});
      await flush();
    }
    expect(state.status).toBe('finished');
    expect(
      (Speech.speak as jest.Mock).mock.calls.map(([part]) => part).join(''),
    ).toBe(text);
    expect(
      (Speech.speak as jest.Mock).mock.calls.every(
        ([part]) => part.length <= 240,
      ),
    ).toBe(true);
  });

  test.each(['android', 'ios'] as const)(
    'pause resumes from native progress on %s and ignores cancelled utterances',
    async platform => {
      jest.replaceProperty(Platform, 'OS', platform);
      reader = new ArticleSpeech(
        'A readable article. '.repeat(30),
        'en',
        value => {
          state = value;
        },
      );
      await reader.play();
      const oldId = mockId;
      mockListeners.onProgress({id: String(oldId), location: 20, length: 8});
      reader.pause();
      mockListeners.onFinish({id: String(oldId)});
      expect(state.status).toBe('paused');
      expect(state.position).toBe(20);
      await reader.play();
      expect((Speech.speak as jest.Mock).mock.calls[1][0]).toBe(
        'A readable article. '.repeat(30).slice(20, 260),
      );
      mockListeners.onStopped({id: String(oldId)});
      expect(state.status).toBe('playing');
    },
  );

  test('leaving during initialization cannot start speech later', async () => {
    let resolve!: (voices: VoiceProps[]) => void;
    (Speech.getAvailableVoices as jest.Mock).mockImplementationOnce(
      () =>
        new Promise(done => {
          resolve = done;
        }),
    );
    reader = new ArticleSpeech('Article', 'en', value => {
      state = value;
    });
    const playing = reader.play();
    await flush();
    reader.dispose();
    resolve([{identifier: 'offline', language: 'en-US'} as VoiceProps]);
    await playing;
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  test('missing device voices and engine errors produce a recoverable error', async () => {
    reader = new ArticleSpeech('Article', 'en', value => {
      state = value;
    });
    (Speech.getAvailableVoices as jest.Mock).mockResolvedValueOnce([]);
    await reader.play();
    expect(state.error).toBe('voice');
    expect(Speech.speak).not.toHaveBeenCalled();
    clearArticleVoiceCache();
    await reader.play();
    mockListeners.onError({id: String(mockId)});
    expect(state.error).toBe('engine');
    await reader.play();
    expect(state.status).toBe('playing');
  });

  test('skip controls clamp positions and restart active speech', async () => {
    reader = new ArticleSpeech('A sentence. '.repeat(50), 'en', value => {
      state = value;
    });
    reader.skip(-15);
    expect(state.position).toBe(0);
    reader.skip(15);
    expect(state.position).toBeGreaterThanOrEqual(195);
    await reader.play();
    reader.skip(-15);
    await flush();
    expect(state.status).toBe('playing');
    reader.skip(10000);
    await flush();
    expect(state.status).toBe('finished');
  });
});

describe('Read-aloud player availability', () => {
  const english = {identifier: 'english-local', language: 'en-US'};
  const uzbek = {identifier: 'uzbek-local', language: 'uz-UZ'};
  let view: TestRenderer.ReactTestRenderer | undefined;
  const player = (language = 'en', title = 'First article') =>
    React.createElement(ArticleSpeechPlayer, {title, language, active: true});
  const visible = () => view!.root.findAllByProps({testID: 'article-speech-player'}).length > 0;
  const emit = (appState: AppStateStatus) => {for (const listener of [...listeners]) listener(appState);};

  beforeEach(() => {
    mockConnected = true; mockReachable = null;
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.clearAllMocks();
    clearArticleVoiceCache();
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([english] as any);
  });
  afterEach(async () => {
    if (view) await act(async () => view!.unmount());
    view = undefined;
  });

  test('a language without a matching device voice has no player or voice error message', async () => {
    await act(async () => {view = TestRenderer.create(player('uz-Latn-UZ'));});
    expect(visible()).toBe(false);
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(view!.toJSON()).toBeNull();
  });

  test('supported articles share one native query, including when Play is pressed', async () => {
    await act(async () => {view = TestRenderer.create(player());});
    expect(visible()).toBe(true);
    expect(view!.root.findAllByProps({testID: 'article-speech-play'})[0].props.accessibilityLabel).toBe('Read aloud');
    await act(async () => view!.unmount());
    await act(async () => {view = TestRenderer.create(player('en', 'Another article'));});
    await act(async () => view!.root.findAllByProps({testID: 'article-speech-play'})[0].props.onPress());
    expect(Speech.speak).toHaveBeenCalled();
    expect(Speech.getAvailableVoices).toHaveBeenCalledTimes(1);
  });

  test('changing language checks the cached voice list and never leaves the previous language player visible', async () => {
    await act(async () => {view = TestRenderer.create(player());});
    await act(async () => view!.update(player('uz-Latn-UZ')));
    expect(visible()).toBe(false);
    await act(async () => view!.update(player('en')));
    expect(visible()).toBe(true);
    expect(Speech.getAvailableVoices).toHaveBeenCalledTimes(1);
  });

  test('returning from settings detects a newly installed voice and a subsequently removed voice', async () => {
    await act(async () => {view = TestRenderer.create(player('uz-Latn-UZ'));});
    expect(visible()).toBe(false);
    await act(async () => {emit('background');});
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([english, uzbek] as any);
    await act(async () => {emit('active');});
    expect(visible()).toBe(true);
    expect(Speech.getAvailableVoices).toHaveBeenCalledTimes(2);
    await act(async () => {emit('background');});
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([english] as any);
    await act(async () => {emit('active');});
    expect(visible()).toBe(false);
  });

  test('voice changes between article screens also invalidate the shared cache', async () => {
    await act(async () => {view = TestRenderer.create(player('uz'));});
    await act(async () => view!.unmount());
    view = undefined;
    emit('background');
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([uzbek] as any);
    emit('active');
    await act(async () => {view = TestRenderer.create(player('uz'));});
    expect(visible()).toBe(true);
    expect(Speech.getAvailableVoices).toHaveBeenCalledTimes(2);
  });

  test('a late voice result uses the current language rather than restoring old-language controls', async () => {
    let finish!: (voices: any[]) => void;
    jest.mocked(Speech.getAvailableVoices).mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
    await act(async () => {view = TestRenderer.create(player());});
    expect(visible()).toBe(false);
    await act(async () => view!.update(player('uz')));
    await act(async () => {finish([english]);});
    expect(visible()).toBe(false);
    expect(Speech.getAvailableVoices).toHaveBeenCalledTimes(1);
  });

  test('temporary engine-query failures hide the player without blocking a later retry', async () => {
    jest.mocked(Speech.getAvailableVoices).mockRejectedValueOnce(new Error('Engine unavailable'));
    await act(async () => {view = TestRenderer.create(player());});
    expect(visible()).toBe(false);
    await act(async () => view!.unmount());
    await act(async () => {view = TestRenderer.create(player());});
    expect(visible()).toBe(true);
  });

  test('playback failures hide the whole unavailable speech section', async () => {
    await act(async () => {view = TestRenderer.create(player());});
    jest.mocked(Speech.speak).mockRejectedValueOnce(new Error('Playback failed'));
    await act(async () => view!.root.findAllByProps({testID: 'article-speech-play'})[0].props.onPress());
    expect(visible()).toBe(false);
    expect(view!.toJSON()).toBeNull();
  });
  test('advertised Ukrainian voices without installed data do not show a player', async () => {
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([
      {identifier: 'uk-ua-local', language: 'uk-UA', notInstalled: true},
    ] as any);
    await act(async () => {view = TestRenderer.create(player('uk'));});
    expect(visible()).toBe(false);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  test('network-only voices disappear offline and return when connectivity returns', async () => {
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([
      {identifier: 'uk-ua-network', language: 'uk-UA', requiresNetwork: true},
    ] as any);
    await act(async () => {view = TestRenderer.create(player('uk'));});
    expect(visible()).toBe(true);
    mockConnected = false;
    await act(async () => view!.update(player('uk')));
    expect(visible()).toBe(false);
    mockConnected = true; mockReachable = null;
    await act(async () => view!.update(player('uk')));
    expect(visible()).toBe(true);
  });

  test('installed local voices remain available offline', async () => {
    mockConnected = false;
    await act(async () => {view = TestRenderer.create(player());});
    expect(visible()).toBe(true);
    await act(async () => view!.root.findAllByProps({testID: 'article-speech-play'})[0].props.onPress());
    expect(Speech.speak).toHaveBeenCalled();
  });

  test('installed local playback and progress survive network and reachability changes', async () => {
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([
      {identifier:'english-network',language:'en-US',requiresNetwork:true},
      {identifier:'device-voice',language:'en-US',requiresNetwork:false},
    ] as any);
    await act(async () => {view = TestRenderer.create(player('en', 'A readable article. '.repeat(30)));});
    await act(async () => view!.root.findByProps({testID:'article-speech-play'}).props.onPress());
    act(() => mockListeners.onProgress({id: String(mockId), location: 200, length: 8}));
    const progress = () => view!.root.findByProps({accessibilityRole:'progressbar'}).props.accessibilityValue.now;
    const before = progress();
    expect(before).toBeGreaterThan(0);
    const stops = jest.mocked(Speech.stop).mock.calls.length;
    mockConnected = false;
    await act(async () => view!.update(player('en', 'A readable article. '.repeat(30))));
    expect(progress()).toBe(before);
    expect(Speech.stop).toHaveBeenCalledTimes(stops);
    mockConnected = true; mockReachable = false;
    await act(async () => view!.update(player('en', 'A readable article. '.repeat(30))));
    expect(progress()).toBe(before);
    expect(Speech.stop).toHaveBeenCalledTimes(stops);
  });
  test('Wi-Fi without internet reachability does not offer a network-only voice', async () => {
    mockReachable = false;
    jest.mocked(Speech.getAvailableVoices).mockResolvedValue([{identifier:'uk-network',language:'uk-UA',requiresNetwork:true}] as any);
    await act(async () => {view = TestRenderer.create(player('uk'));});
    expect(visible()).toBe(false);
  });

});
