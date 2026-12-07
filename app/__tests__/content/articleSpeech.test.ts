import Speech, {VoiceProps} from '@mhpdev/react-native-speech';
import {Platform} from 'react-native';
import {
  ArticleSpeech,
  articleSpeechText,
  selectArticleVoice,
  SpeechState,
} from '../../services/articleSpeech';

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
beforeEach(() => {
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
