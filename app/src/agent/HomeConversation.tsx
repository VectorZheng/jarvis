import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Tap } from '../talk/press';
import { ConversationOrb, FlowSurface, FlowText, type GlassTarget } from '../recovery/ConversationMotion';
import type { Message } from '../recovery/types';
import type { AssistantReply } from '../recovery/client';
import { FloatingChoices } from '../recovery/FloatingChoices';
import { inkOnAccent, themeGlassFill, themeHairline, type HomeTheme } from '../theme/homeTheme';

const TOPICS = {
  general: '随身对话',
  sleep: '睡眠与恢复',
  fitness: '运动与训练',
  diet: '饮食安排',
  budget: '预算与开销',
};

export function HomeConversation({
  messages,
  result,
  busy,
  pending,
  error,
  onRetry,
  onReset,
  onOpenRecovery,
  onOpenToday,
  onOpenSettings,
  theme,
}: {
  messages: Message[];
  result: AssistantReply | null;
  busy: boolean;
  pending: string;
  error: string;
  onRetry: () => void;
  onReset: () => void;
  onOpenRecovery?: () => void;
  onOpenToday?: () => void;
  onOpenSettings?: () => void;
  theme: HomeTheme;
}) {
  const hairline = themeHairline(theme);
  const dark = theme.mode !== 'light';
  const tone = dark ? 'dark' : 'light';
  const primaryText = dark ? '#F5F5F7' : '#1C1C1E';
  const mutedText = dark ? 'rgba(235,235,245,0.62)' : '#636366';

  return (
    <View testID="home-conversation" style={s.conversation}>
      <View style={s.heading}>
        <View style={[s.topicBadge, dark && { backgroundColor: 'rgba(255,255,255,0.10)' }]}>
          <Ionicons name="sparkles" size={12} color={dark ? '#A5B4FC' : '#5856D6'} />
          <Text style={[s.topic, { color: primaryText }]} testID="home-conversation-topic">
            {TOPICS[result?.topic || 'general']}
          </Text>
        </View>
        <Tap onPress={onReset} disabled={busy} accessibilityLabel="结束这次首页对话" style={[s.reset, dark && { backgroundColor: 'rgba(255,255,255,0.10)' }]}>
          <Ionicons name="trash-outline" size={15} color={mutedText} />
          <Text style={[s.resetTxt, { color: mutedText }]}>清空</Text>
        </Tap>
      </View>

      {messages.map((message) => (
        <FlowSurface
          key={message.id}
          tone={tone}
          style={
            message.role === 'user'
              ? [
                  s.user,
                  {
                    backgroundColor: dark ? '#302E2A' : '#EFEAE1',
                    borderColor: dark ? 'rgba(243,239,232,0.10)' : 'rgba(62,54,46,0.08)',
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]
              : [
                  s.reply,
                  {
                    backgroundColor: dark ? '#23221F' : '#FFFFFF',
                    borderColor: dark ? 'rgba(243,239,232,0.08)' : 'rgba(62,54,46,0.08)',
                  },
                ]
          }
        >
          <Text style={message.role === 'user' ? [s.userText, { color: dark ? '#F3EFE8' : '#26231F' }] : [s.text, { color: primaryText }]}>
            {message.content}
          </Text>
        </FlowSurface>
      ))}

      {busy ? (
        <FlowSurface tone={tone} style={[s.reply, { backgroundColor: themeGlassFill(theme), borderColor: hairline }]} testID="home-conversation-pending">
          <View style={s.status}>
            <ConversationOrb active />
            <Text style={[s.meta, { color: mutedText }]}>{pending ? '正在回复…' : '在听，也在思考…'}</Text>
          </View>
          {pending ? <FlowText text={pending} streaming style={[s.text, { color: primaryText }]} /> : null}
        </FlowSurface>
      ) : null}

      {!busy &&
        result?.cards.map((card, index) => (
          <FlowSurface
            key={`${messages.length}-${index}`}
            tone={tone}
            delay={index * 65}
            style={[s.card, { backgroundColor: themeGlassFill(theme), borderColor: hairline }]}
          >
            <Text style={[s.cardTitle, { color: primaryText }]}>{card.title}</Text>
            {card.rows.map((row, i) => (
              <View key={i} style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hairline, paddingTop: 10 }]}>
                <Text style={[s.rowLabel, { color: mutedText }]}>{row.label}</Text>
                <Text style={[s.value, { color: primaryText }]}>{row.value}</Text>
              </View>
            ))}
            <Text style={[s.meta, { color: mutedText }]}>{card.basis}</Text>
          </FlowSurface>
        ))}

      {error ? (
        <View style={[s.card, { backgroundColor: themeGlassFill(theme), borderColor: hairline }]} testID="home-conversation-error">
          <View style={s.status}>
            <Ionicons name="information-circle-outline" size={18} color={dark ? '#FBBF24' : '#D97706'} />
            <Text style={[s.meta, { color: primaryText, fontWeight: '500', marginLeft: 6, flex: 1 }]}>{error}</Text>
          </View>
          <View style={s.errActions}>
            <Tap onPress={onRetry} style={[s.errPill, { backgroundColor: dark ? '#FFFFFF' : '#1C1C1E' }]} testID="home-conversation-retry">
              <Text style={{ fontSize: 13, fontWeight: '600', color: dark ? '#1C1C1E' : '#FFFFFF' }}>重试消息</Text>
            </Tap>
            {onOpenSettings ? (
              <Tap onPress={onOpenSettings} style={[s.errPillSecondary, { backgroundColor: dark ? 'rgba(10,132,255,0.22)' : 'rgba(0,122,255,0.12)' }]} testID="home-conversation-apikey">
                <Text style={{ fontSize: 13, fontWeight: '600', color: dark ? '#64D2FF' : '#007AFF' }}>配置 API Key ›</Text>
              </Tap>
            ) : null}
            {onOpenRecovery ? (
              <Tap onPress={onOpenRecovery} style={[s.errPillSecondary, dark && { backgroundColor: 'rgba(255,255,255,0.12)' }]} testID="home-conversation-demo-recovery">
                <Text style={{ fontSize: 13, fontWeight: '500', color: primaryText }}>体验睡眠示例 ›</Text>
              </Tap>
            ) : null}
            {onOpenToday ? (
              <Tap onPress={onOpenToday} style={[s.errPillSecondary, dark && { backgroundColor: 'rgba(255,255,255,0.12)' }]} testID="home-conversation-today">
                <Text style={{ fontSize: 13, fontWeight: '500', color: primaryText }}>看今日会商 ›</Text>
              </Tap>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function HomeComposer({
  input,
  busy,
  onChange,
  onSend,
  onStop,
  choices,
  onChoose,
  blurTarget,
  theme,
}: {
  input: string;
  busy: boolean;
  onChange: (text: string) => void;
  onSend: () => void;
  onStop: () => void;
  choices: string[];
  onChoose: (value: string) => void;
  blurTarget?: GlassTarget;
  theme: HomeTheme;
}) {
  const dark = theme.mode !== 'light';
  const tone = dark ? 'dark' : 'light';
  const hasText = Boolean(input.trim());

  return (
    <View style={s.dock} testID="home-conversation-dock">
      <FloatingChoices
        choices={busy ? [] : choices}
        onChoose={onChoose}
        disabled={busy}
        testIDPrefix="home-quick"
        blurTarget={blurTarget}
        textColor={dark ? '#F5F5F7' : '#1C1C1E'}
        iconColor={dark ? '#EBEBF5' : '#636366'}
        tone={tone}
      />
      <FlowSurface
        tone={tone}
        style={[
          s.composer,
          dark
            ? { backgroundColor: '#1E1F26', borderColor: 'rgba(255,255,255,0.18)' }
            : { backgroundColor: '#FFFFFF', borderColor: 'rgba(60,60,67,0.12)' },
        ]}
        blurTarget={blurTarget}
        animate={false}
      >
        <ConversationOrb active={busy} input={input} />
        <TextInput
          testID="home-conversation-input"
          value={input}
          onChangeText={onChange}
          editable={!busy}
          style={[
            s.input,
            { color: dark ? '#FFFFFF' : '#1C1C1E' },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as never),
          ]}
          placeholder="继续说说你的想法…"
          placeholderTextColor={dark ? 'rgba(235,235,245,0.58)' : '#8E8E93'}
          maxLength={2000}
          returnKeyType="send"
          onSubmitEditing={onSend}
        />
        <Tap
          style={[
            s.send,
            {
              backgroundColor: busy || hasText
                ? (dark ? '#FFFFFF' : '#1C1C1E')
                : (dark ? 'rgba(255,255,255,0.14)' : 'rgba(118,118,128,0.14)'),
            },
          ]}
          disabled={!busy && !hasText}
          onPress={busy ? onStop : onSend}
          testID="home-conversation-send"
          accessibilityLabel={busy ? '停止回复' : '发送'}
        >
          <Ionicons
            name={busy ? 'stop' : 'arrow-up'}
            size={busy ? 14 : 18}
            color={busy || hasText ? inkOnAccent(theme) : (dark ? 'rgba(235,235,245,0.35)' : 'rgba(60,60,67,0.35)')}
          />
        </Tap>
      </FlowSurface>
    </View>
  );
}

const s = StyleSheet.create({
  conversation: { gap: 14, paddingBottom: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  topicBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(88, 86, 214, 0.10)',
  },
  topic: { fontSize: 12, fontWeight: '600' },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(118, 118, 128, 0.10)',
  },
  resetTxt: { fontSize: 12, fontWeight: '500' },
  user: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderBottomRightRadius: 6,
  },
  userText: { fontSize: 14.5, lineHeight: 21, color: '#FFFFFF', fontWeight: '400' },
  reply: { gap: 6, padding: 16, borderRadius: 20, borderBottomLeftRadius: 6, borderWidth: StyleSheet.hairlineWidth },
  text: { fontSize: 15, lineHeight: 24 },
  status: { flexDirection: 'row', alignItems: 'center' },
  meta: { fontSize: 12, lineHeight: 18 },
  card: { padding: 18, borderRadius: 20, gap: 11, borderWidth: StyleSheet.hairlineWidth },
  cardTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  row: { flexDirection: 'row', gap: 14 },
  rowLabel: { width: 72, fontSize: 12.5, lineHeight: 20 },
  value: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  errActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  errPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  errPillSecondary: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(118, 118, 128, 0.12)' },
  dock: { marginHorizontal: 16, marginTop: 8, marginBottom: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 5,
    paddingLeft: 4,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 52,
    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08)',
  },
  input: { flex: 1, minWidth: 0, minHeight: 42, fontSize: 15, paddingHorizontal: 4 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
