import { Ionicons } from '@expo/vector-icons';
import React, { memo, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { type HomeTheme } from '../theme/homeTheme';
import { radius } from '../theme/tokens';
import { Tap } from '../talk/press';
import { HomeComposer } from './HomeConversation';
import { FlowSurface, type GlassTarget } from '../recovery/ConversationMotion';
import { FloatingChoices } from '../recovery/FloatingChoices';

/** Both inputs share a draft without subscribing the screen or sheet to keystrokes. */
export function createHomeDraft() {
  let value = '';
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => value,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    set: (next: string) => { if (next === value) return; value = next; listeners.forEach((listener) => listener()); },
  };
}
export type HomeDraft = ReturnType<typeof createHomeDraft>;
type Props = {
  draft: HomeDraft;
  busy: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
  choices: string[];
  onChoose: (value: string) => void;
  blurTarget?: GlassTarget;
  theme: HomeTheme;
  onMicPress?: () => void;
};

export const HomeInputBar = memo(function HomeInputBar({
  draft,
  busy,
  onChange,
  onSend,
  onFocus,
  onBlur,
  choices,
  onChoose,
  blurTarget,
  theme,
  onMicPress,
}: Props & { onFocus: () => void; onBlur: () => void }) {
  const value = useSyncExternalStore(draft.subscribe, draft.getSnapshot, draft.getSnapshot);
  const dark = theme.mode !== 'light';
  const tone = dark ? 'dark' : 'light';
  const hasText = Boolean(value.trim());

  return (
    <View style={s.dock} testID="home-input-dock">
      <FloatingChoices
        choices={busy ? [] : choices}
        disabled={busy}
        onChoose={onChoose}
        testIDPrefix="home-opening-choice"
        blurTarget={blurTarget}
        textColor={dark ? '#F5F5F7' : '#1C1C1E'}
        iconColor={dark ? '#EBEBF5' : '#636366'}
        tone={tone}
      />
      <FlowSurface
        style={[
          s.bar,
          dark
            ? { backgroundColor: '#252420', borderColor: 'rgba(243,239,232,0.14)' }
            : { backgroundColor: '#FFFFFF', borderColor: 'rgba(62,54,46,0.13)' },
        ]}
        blurTarget={blurTarget}
        blurIntensity={32}
        animate={false}
        tone={tone}
      >
        {onMicPress ? (
          <Tap
            accessibilityRole="button"
            accessibilityLabel="语音输入"
            feedback="light"
            disabled={busy}
            onPress={onMicPress}
            style={[s.micBtn, dark ? { backgroundColor: 'rgba(243,239,232,0.08)' } : { backgroundColor: '#F2EEE6' }]}
          >
            <Ionicons name="mic-outline" size={19} color={dark ? '#D6D0C6' : '#6B655D'} />
          </Tap>
        ) : null}
        <TextInput
          testID="agent-input"
          value={value}
          onChangeText={onChange}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder="随便聊聊，或说说今天想安排什么…"
          accessibilityLabel="和 Jarvis 说话"
          placeholderTextColor={dark ? '#8B857C' : '#968F86'}
          style={[
            s.input,
            { color: dark ? '#F3EFE8' : '#26231F' },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as never),
          ]}
          onSubmitEditing={onSend}
          returnKeyType="send"
          maxLength={2000}
          editable={!busy}
        />
        <Tap
          testID="agent-send"
          accessibilityRole="button"
          feedback="light"
          disabled={!hasText || busy}
          onPress={onSend}
          style={[
            s.send,
            { backgroundColor: hasText ? (dark ? '#D97757' : '#C96442') : (dark ? 'rgba(243,239,232,0.10)' : '#EFEAE1') },
          ]}
          accessibilityLabel="发送"
        >
          <Ionicons
            name="arrow-up"
            size={18}
            color={hasText ? '#FFFFFF' : (dark ? '#7C776E' : '#968F86')}
          />
        </Tap>
      </FlowSurface>
    </View>
  );
});

export const HomeDraftComposer = memo(function HomeDraftComposer({
  draft,
  busy,
  onChange,
  onSend,
  onStop,
  choices,
  onChoose,
  blurTarget,
  theme,
}: Props & { onStop: () => void }) {
  const input = useSyncExternalStore(draft.subscribe, draft.getSnapshot, draft.getSnapshot);
  return (
    <HomeComposer
      input={input}
      busy={busy}
      onChange={onChange}
      onSend={onSend}
      onStop={onStop}
      choices={choices}
      onChoose={onChoose}
      blurTarget={blurTarget}
      theme={theme}
    />
  );
});

const s = StyleSheet.create({
  dock: { marginHorizontal: 18, marginBottom: 6 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 6,
    minHeight: 52,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 4px 20px rgba(15, 23, 42, 0.06)',
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(118, 118, 128, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '400', paddingVertical: 8, paddingHorizontal: 4 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
