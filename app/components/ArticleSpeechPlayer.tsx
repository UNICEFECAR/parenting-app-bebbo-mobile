import React, {useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useTranslation} from 'react-i18next';
import Svg, {G, Path, Rect, Text as SvgText} from 'react-native-svg';
import {ThemeContext} from 'styled-components/native';
import {useCommittedRef} from '../customHooks/useCommittedRef';
import useNetInfoHook from '../customHooks/useNetInfoHook';
import {
  ArticleSpeech,
  articleSpeechText,
  getArticleVoices,
  selectArticleVoice,
  SPEECH_CHARACTERS_PER_SECOND,
  SpeechState,
} from '../services/articleSpeech';

type Props = {
  title?: string;
  summary?: string;
  body?: string;
  language: string;
  active: boolean;
  backgroundColor?: string;
  borderColor?: string;
};
const initialState: SpeechState = {position: 0, status: 'paused'};
const time = (characters: number) => {
  const seconds = Math.round(characters / SPEECH_CHARACTERS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function SkipIcon({forward, color}: {forward?: boolean; color: string}) {
  return (
    <Svg width={32} height={32} viewBox="0 0 32 32" accessibilityElementsHidden>
      <G transform={forward ? undefined : 'translate(32 0) scale(-1 1)'}>
        <Path
          d="M12 1l4 4-4 4M16 5a11 11 0 1 0 10.4 7.4"
          fill="none"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
      <SvgText
        x={16}
        y={21}
        textAnchor="middle"
        fontSize={11}
        fontWeight="600"
        fill={color}>
        15
      </SvgText>
    </Svg>
  );
}

export default function ArticleSpeechPlayer({
  title,
  summary,
  body,
  language,
  active,
  backgroundColor,
  borderColor,
}: Props) {
  const {t} = useTranslation();
  const network = useNetInfoHook();
  const connected = network.isConnected === true && network.netValue?.isReachable !== false;
  const latestConnectivity = useCommittedRef(connected);
  const theme = useContext(ThemeContext);
  const accent = theme?.colors.PRIMARY_COLOR ?? '#2B2F84';
  const text = useMemo(
    () => articleSpeechText(title, summary, body),
    [title, summary, body],
  );
  const controller = useRef<ArticleSpeech | null>(null);
  const [state, setState] = useState(initialState);
  const [voice, setVoice] = useState<{language: string; networkOnly?: boolean; id?: string}>({language});
  const latestVoice = useCommittedRef(voice);
  const hasText = Boolean(text);
  useEffect(() => {
    if (!active || !hasText) return;
    let mounted = true;
    let generation = 0;
    const checkVoice = async () => {
      const current = ++generation;
      let selected: ReturnType<typeof selectArticleVoice> = undefined;
      try {
        const voices = await getArticleVoices();
        const previous = voices.find(item => item.identifier === latestVoice.current.id);
        const previousIsLocal = previous && !(previous as any).requiresNetwork && !/(?:^|[-_])network(?:$|[-_])/i.test(previous.identifier);
        selected = previousIsLocal && selectArticleVoice([previous], language, connected) || selectArticleVoice(voices, language, connected);
      }
      catch { /* An unavailable speech engine must not block reading the article. */ }
      if (mounted && current === generation) setVoice({language, id: selected?.identifier, networkOnly: Boolean((selected as any)?.requiresNetwork || /(?:^|[-_])network(?:$|[-_])/i.test(selected?.identifier || ''))});
    };
    void checkVoice();
    const subscription = AppState.addEventListener('change', value => {
      if (value === 'active') void checkVoice();
      else generation++;
    });
    return () => {mounted = false; subscription.remove();};
  }, [language, active, hasText, connected, latestVoice]);
  const voiceId = voice.language === language && (connected || !voice.networkOnly) ? voice.id : undefined;
  useEffect(() => {
    setState(initialState);
    if (!active || !text || !voiceId) return;
    const reader = new ArticleSpeech(text, language, setState, latestConnectivity.current);
    controller.current = reader;
    const subscription = AppState.addEventListener('change', value => {
      if (value !== 'active') reader.pause();
    });
    return () => {
      reader.dispose();
      controller.current = null;
      subscription.remove();
    };
  }, [text, language, active, voiceId, latestConnectivity]);
  if (!text || !voiceId || state.status === 'error') return null;

  const playing = state.status === 'playing';
  const loading = state.status === 'loading';
  const progress = Math.round((state.position / text.length) * 100);
  const playLabel = playing
    ? t('articleSpeechPause')
    : t('articleSpeechPlay');
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: backgroundColor ?? theme?.colors.ARTICLES_TINTCOLOR,
          borderColor: borderColor ?? theme?.colors.ARTICLES_COLOR,
        },
      ]}
      testID="article-speech-player">
      <View style={styles.header}>
        <Svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          accessibilityElementsHidden>
          <Path
            d="M4 14v-3a8 8 0 0 1 16 0v3"
            stroke={accent}
            strokeWidth={2}
            fill="none"
          />
          <Rect
            x={3}
            y={12}
            width={5}
            height={9}
            rx={2}
            stroke={accent}
            strokeWidth={2}
            fill="none"
          />
          <Rect
            x={16}
            y={12}
            width={5}
            height={9}
            rx={2}
            stroke={accent}
            strokeWidth={2}
            fill="none"
          />
        </Svg>
        <Text style={[styles.label, {color: accent}]}>
          {t('articleSpeechListen')}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('articleSpeechProgress')}
        accessibilityValue={{min: 0, max: 100, now: progress}}
        style={styles.track}>
        <View
          style={[
            styles.progress,
            {width: `${progress}%`, backgroundColor: accent},
          ]}
        />
      </View>
      <View style={styles.controls}>
        <Pressable
          testID="article-speech-back"
          style={styles.button}
          disabled={!active || loading}
          accessibilityRole="button"
          accessibilityLabel={t('articleSpeechBack')}
          onPress={() => controller.current?.skip(-15)}>
          <SkipIcon color={accent} />
        </Pressable>
        <Pressable
          testID="article-speech-play"
          style={styles.button}
          disabled={!active || loading}
          accessibilityRole="button"
          accessibilityLabel={playLabel}
          onPress={() => {
            if (playing) controller.current?.pause();
            else
              void controller.current?.play(
                state.position >= text.length ? 0 : state.position,
              );
          }}>
          {loading ? (
            <ActivityIndicator color={accent} />
          ) : (
            <Svg
              width={28}
              height={28}
              viewBox="0 0 24 24"
              accessibilityElementsHidden>
              {playing ? (
                <Path d="M6 3h4v18H6zM14 3h4v18h-4z" fill={accent} />
              ) : (
                <Path d="M5 2v20l16-10z" fill={accent} />
              )}
            </Svg>
          )}
        </Pressable>
        <Pressable
          testID="article-speech-forward"
          style={styles.button}
          disabled={!active || loading}
          accessibilityRole="button"
          accessibilityLabel={t('articleSpeechForward')}
          onPress={() => controller.current?.skip(15)}>
          <SkipIcon forward color={accent} />
        </Pressable>
        <Text style={styles.time}>
          {t('articleSpeechTime', {
            elapsed: time(state.position),
            total: time(text.length),
          })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  label: {fontSize: 16, fontWeight: '600', flexShrink: 1},
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF99',
    overflow: 'hidden',
  },
  progress: {height: 4},
  controls: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    marginTop: 6,
  },
  button: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: {
    fontSize: 14,
    color: '#454545',
    flex: 1,
    textAlign: 'right',
    writingDirection: 'ltr',
  },
});
