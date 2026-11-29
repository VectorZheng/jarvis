import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { saveLlmConfigApi, testLlmConfigApi } from '../api/council';
import { ContentArrival } from '../components/ContentArrival';
import { DozeShowcase } from '../components/DozeShowcase';
import { SketchIcon, type SketchIconName } from '../components/SketchIcons';
import { Card, Chip, g, Group, PrimaryButton, RoleIcon, Row, SecondaryButton, Segmented, StrongPill, TextBtn } from '../components/ui';
import { API_BASE } from '../config';
import { type AppearancePreference, useAppTheme } from '../theme/tokens';
import type { CompareResult, HabitRule, Role, RolePreview } from '../types';

export function fmtTime(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? iso
    : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const isPlaceholder = (r: Role) => r.status === 'placeholder';

const SETTING_TO_SKETCH: Record<string, SketchIconName> = {
  add: 'plus',
  moon: 'sleep',
  sunny: 'sun',
  'radio-button-on': 'sparkles',
  browsers: 'window',
  'eye-outline': 'eye',
  'cloud-done': 'cloud',
  'cloud-offline': 'cloud',
  key: 'key',
  refresh: 'refresh',
  heart: 'heart',
  layers: 'team',
  sparkles: 'sparkles',
  reload: 'refresh',
};

/** Beside-style borderless hand-drawn monoline setting icon (zero heavy colored squircle boxes) */
function SettingSquircle({
  icon,
  fg,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  fg: string;
  bg?: string;
}) {
  const sketch = SETTING_TO_SKETCH[String(icon)] ?? 'sparkles';
  return (
    <View style={st.squircle}>
      <SketchIcon name={sketch} size={20} color={fg} strokeWidth={2.05} />
    </View>
  );
}

export function Team({ roles, newIds, onOpen, onHire }: { roles: Role[]; newIds: string[]; onOpen: (id: string) => void; onHire: () => void }) {
  const { isDark, colors, type } = useAppTheme();
  const onDuty = roles.filter((r) => !isPlaceholder(r)).length;
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 4 }}>
        <ContentArrival delay={0}><Text style={[st.eyebrow, { color: colors.text3 }]}>你的日常小帮手</Text></ContentArrival>
        <ContentArrival delay={40}><Text style={type.largeTitle}>秘书团</Text></ContentArrival>
        <ContentArrival delay={80}>
          <Text style={[g.sub, { color: colors.text2 }]}>{onDuty ? `${onDuty} 位专职秘书在岗，独立盯数据后再会商` : '你的秘书团正在准备中'}</Text>
        </ContentArrival>
      </View>

      <ContentArrival delay={95}>
        <DozeShowcase />
      </ContentArrival>

      <Group title="在岗与预置角色" testID="role-list">
        {roles.map((r, i) => {
          const ph = isPlaceholder(r);
          return (
            <ContentArrival key={r.id} delay={100 + i * 45}>
              <Row onPress={ph ? undefined : () => onOpen(r.id)} testID={`role-${r.id}`}>
                <View style={st.roleRow}>
                  <RoleIcon id={r.id} muted={ph} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={g.hstack}>
                      <Text style={[type.body, { fontWeight: '600' }, ph && { color: colors.text3 }]}>{r.name}</Text>
                      {newIds.includes(r.id) ? <StrongPill text="新上岗" tone="new" /> : null}
                    </View>
                    <Text style={[g.sub, { color: ph ? colors.text3 : colors.text2 }]} numberOfLines={1}>{r.duty}</Text>
                  </View>
                  {ph ? (
                    <View style={[st.pendingBadge, { backgroundColor: colors.surface }]}>
                      <Text style={[st.pendingBadgeTxt, { color: colors.text3 }]}>待开放</Text>
                    </View>
                  ) : (
                    <View style={[g.hstack, { gap: 4 }]}>
                      {r.learned_count > 0 ? (
                        <View style={[st.countBadge, { backgroundColor: isDark ? 'rgba(10,132,255,0.20)' : 'rgba(0,122,255,0.10)' }]}>
                          <Text style={[st.countBadgeTxt, { color: colors.blue }]}>{r.learned_count} 条习惯</Text>
                        </View>
                      ) : null}
                      <Ionicons name="chevron-forward" size={16} color={colors.text3} />
                    </View>
                  )}
                </View>
              </Row>
            </ContentArrival>
          );
        })}
        <ContentArrival delay={100 + roles.length * 45}>
          <Row last onPress={onHire} testID="btn-hire">
            <View style={g.hstack}>
              <SettingSquircle icon="add" fg={colors.blue} bg={isDark ? 'rgba(10, 132, 255, 0.20)' : 'rgba(0, 122, 255, 0.12)'} />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '600', color: colors.blue }]}>招一位新秘书</Text>
                <Text style={type.caption}>用一句话描述需求，确认职责边界后上岗</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.text3} />
            </View>
          </Row>
        </ContentArrival>
      </Group>

      <ContentArrival delay={160 + roles.length * 45}>
        <Text style={[type.caption, { marginHorizontal: 6 }]}>
          每位秘书都有明确的「不做」边界；医疗诊断、减重承诺与投资建议由确定性规则永久拦截。
        </Text>
      </ContentArrival>
    </View>
  );
}

function Diff({ before, after }: { before: string; after: string }) {
  const { colors, type } = useAppTheme();
  let p = 0; while (p < before.length && before[p] === after[p]) p++;
  let s = 0; while (s < before.length - p && s < after.length - p && before[before.length - 1 - s] === after[after.length - 1 - s]) s++;
  return (
    <Text style={type.body}>
      {after.slice(0, p)}
      <Text style={{ fontWeight: '700', color: colors.blue }}>{after.slice(p, after.length - s)}</Text>
      {after.slice(after.length - s)}
    </Text>
  );
}

export function RoleDetail({ role, rules, compare, onRevoke, onFire }: {
  role: Role | undefined;
  rules: HabitRule[];
  compare: CompareResult | null;
  onRevoke: (id: string) => void;
  onFire?: (id: string) => void;
}) {
  const { colors, type } = useAppTheme();
  if (!role) return <Text style={[g.sub, { color: colors.text2 }]}>角色不存在</Text>;
  const a = compare?.after.handoffs.find((x) => x.role === role.id);
  const b = compare?.before.handoffs.find((x) => x.role === role.id);

  return (
    <View style={{ gap: 18 }} testID="role-detail">
      <ContentArrival>
        <Card style={{ padding: 18, gap: 10 }}>
          <View style={[g.hstack, { justifyContent: 'space-between' }]}>
            <View style={[g.hstack, { gap: 12 }]}>
              <RoleIcon id={role.id} size={24} />
              <View>
                <Text style={[type.headline, { fontSize: 22 }]}>{role.name}</Text>
                <Text style={type.caption}>{role.core ? '核心常驻秘书' : '扩编上岗秘书'}</Text>
              </View>
            </View>
            {!role.core && onFire ? (
              <TextBtn danger testID={`fire-${role.id}`} label="停用" onPress={() => onFire(role.id)} />
            ) : null}
          </View>
          <Text style={type.body}>{role.duty}</Text>
          <View style={[st.boundaryPill, { backgroundColor: colors.surface }]}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.text2} />
            <Text style={[type.caption, { color: colors.text2, flex: 1 }]}>安全边界 · 不做：{role.not_do}</Text>
          </View>
        </Card>
      </ContentArrival>

      <ContentArrival delay={90}>
        <Group title="学到的习惯偏好" footer="习惯仅在安全仲裁通过后生效；点击撤销后，下一次会商立即恢复默认方案。" testID="habit-rules">
          {rules.length === 0 ? (
            <Row last>
              <Text style={[g.sub, { color: colors.text2 }]}>尚未记录习惯。在「今日」交接班卡点开该秘书建议 →「不合适」即可反馈。</Text>
            </Row>
          ) : (
            rules.map((r, i) => (
              <Row key={r.id} last={i === rules.length - 1}>
                <View style={[g.hstack, { justifyContent: 'space-between' }]}>
                  <Text style={[type.body, { fontWeight: '600', flex: 1 }]}>{r.text}</Text>
                  <TextBtn danger testID={`revoke-${r.key}`} label="撤销" onPress={() => onRevoke(r.id)} />
                </View>
                <Text style={[g.sub, { color: colors.text2 }]}>{r.because.startsWith('因为') ? r.because : `因为你上次说「${r.because}」`}</Text>
                <Text style={type.caption}>{fmtTime(r.learned_at)}</Text>
              </Row>
            ))
          )}
        </Group>
      </ContentArrival>

      <ContentArrival delay={160}>
        <Group title="进化前后对比（上周 vs 这周）" footer="同一组状态输入下：未应用习惯 vs 应用已学习惯后的差异。" testID="compare-view">
          {a && b && a.action !== b.action ? (
            <>
              <Row>
                <Text style={[type.caption, { fontWeight: '600' }]}>调整前（默认）</Text>
                <Text style={[type.body, { color: colors.text3, textDecorationLine: 'line-through' }]}>{b.action}</Text>
              </Row>
              <Row last>
                <Text style={[type.caption, { color: colors.blue, fontWeight: '600' }]}>调整后（当前生效）</Text>
                <Diff before={b.action} after={a.action} />
              </Row>
            </>
          ) : (
            <Row last>
              <Text style={[g.sub, { color: colors.text2 }]}>当前状态输入下，前后建议一致（暂无影响此条的习惯规则）。</Text>
            </Row>
          )}
        </Group>
      </ContentArrival>
    </View>
  );
}

export function Habits({ rules, roles, onOpen, onRevoke }: { rules: HabitRule[]; roles: Role[]; onOpen: (id: string) => void; onRevoke?: (id: string) => void }) {
  const { isDark, colors, type } = useAppTheme();
  const name = (id: string) => roles.find((r) => r.id === id)?.name ?? id;
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 4 }}>
        <ContentArrival delay={0}><Text style={[st.eyebrow, { color: colors.text3 }]}>记住的小习惯</Text></ContentArrival>
        <ContentArrival delay={40}><Text style={type.largeTitle}>习惯记忆</Text></ContentArrival>
        <ContentArrival delay={80}>
          <Text style={[g.sub, { color: colors.text2 }]}>
            {rules.length ? `已透明记住 ${rules.length} 条偏好，每一条都可溯源、可随时撤销` : '还没有学到习惯，你在会商卡上的反馈会透明记录在这里'}
          </Text>
        </ContentArrival>
      </View>

      <Group title={rules.length ? '全部已学规则' : undefined}>
        {rules.length === 0 ? (
          <ContentArrival delay={120}>
            <Row last>
              <View style={{ paddingVertical: 14, alignItems: 'center', gap: 6 }}>
                <View style={[st.squircle, { width: 42, height: 42, borderRadius: 13, backgroundColor: isDark ? 'rgba(125,122,255,0.20)' : 'rgba(88,86,214,0.10)' }]}>
                  <Ionicons name="bookmark-outline" size={20} color={colors.indigo} />
                </View>
                <Text style={[type.body, { fontWeight: '600', marginTop: 4 }]}>暂无习惯规则</Text>
                <Text style={[g.sub, { color: colors.text2, textAlign: 'center', maxWidth: 260 }]}>
                  不是黑箱记忆。每次你在今日卡片点「不合适」，学到的规则和原因都会清晰列在这里。
                </Text>
              </View>
            </Row>
          </ContentArrival>
        ) : (
          rules.map((r, i) => (
            <ContentArrival key={r.id} delay={100 + i * 50}>
              <Row last={i === rules.length - 1} onPress={() => onOpen(r.role)}>
                <View style={st.roleRow}>
                  <RoleIcon id={r.role} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={[g.hstack, { justifyContent: 'space-between' }]}>
                      <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>{name(r.role)}</Text>
                      {onRevoke ? (
                        <TextBtn danger testID={`habits-revoke-${r.key}`} label="撤销" onPress={() => onRevoke(r.id)} />
                      ) : (
                        <Ionicons name="chevron-forward" size={15} color={colors.text3} />
                      )}
                    </View>
                    <Text style={[type.body, { fontWeight: '600' }]}>{r.text}</Text>
                    <Text style={type.caption}>{r.because.startsWith('因为') ? r.because : `因为你上次说「${r.because}」`}</Text>
                  </View>
                </View>
              </Row>
            </ContentArrival>
          ))
        )}
      </Group>

      {rules.length ? (
        <ContentArrival delay={160 + rules.length * 50}>
          <Text style={[type.caption, { marginHorizontal: 6 }]}>轻点任意规则可查看「调整前 vs 调整后」完整对比。</Text>
        </ContentArrival>
      ) : null}
    </View>
  );
}

export type ServerHealth = {
  online: boolean;
  version?: string;
  llmConfigured: boolean;
  model?: string;
  baseUrl?: string;
  keyHint?: string;
};

const LLM_PRESETS = [
  { id: 'gemini', label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'qwen', label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
] as const;

function LlmKeyConfigCard({
  health,
  onSaved,
}: {
  health: ServerHealth;
  onSaved: () => void;
}) {
  const { isDark, colors, type } = useAppTheme();
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(health.baseUrl || 'https://generativelanguage.googleapis.com/v1beta/openai');
  const [model, setModel] = useState(health.model || 'gemini-2.5-flash');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const applyPreset = (p: (typeof LLM_PRESETS)[number]) => {
    setBaseUrl(p.baseUrl);
    setModel(p.model);
    setFeedback(null);
  };

  const onSave = async () => {
    if (!apiKey.trim() && !health.llmConfigured) {
      setFeedback({ ok: false, text: '请先粘贴你的 API Key。' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await saveLlmConfigApi({
        api_key: apiKey.trim() || undefined,
        base_url: baseUrl.trim(),
        model: model.trim(),
      });
      if (res.ok) {
        setApiKey('');
        setFeedback({ ok: true, text: `已保存并立即生效（${res.llm?.model || model}），可直接回首页对话。` });
        onSaved();
      } else {
        setFeedback({ ok: false, text: res.message || '保存失败' });
      }
    } finally {
      setBusy(false);
    }
  };

  const onTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await testLlmConfigApi({
        api_key: apiKey.trim() || undefined,
        base_url: baseUrl.trim(),
        model: model.trim(),
      });
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  };

  const onClear = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await saveLlmConfigApi({ clear: true });
      if (res.ok) {
        setApiKey('');
        setFeedback({ ok: true, text: '已清除本机保存的 API Key。' });
        onSaved();
      } else {
        setFeedback({ ok: false, text: res.message || '清除失败' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }} testID="llm-config-form">
      <View style={{ gap: 6 }}>
        <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>快捷选择模型服务商（OpenAI 兼容）</Text>
        <View style={[g.hstack, { flexWrap: 'wrap', gap: 7 }]}>
          {LLM_PRESETS.map((p) => (
            <Chip
              key={p.id}
              label={p.label}
              on={baseUrl.trim().replace(/\/$/, '') === p.baseUrl}
              onPress={() => applyPreset(p)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <View style={[g.hstack, { justifyContent: 'space-between' }]}>
          <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>API Key</Text>
          {health.keyHint ? (
            <Text style={[type.caption, { color: colors.green }]}>当前已配置：{health.keyHint}</Text>
          ) : null}
        </View>
        <View style={[st.keyInputRow, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <TextInput
            testID="llm-api-key-input"
            value={apiKey}
            onChangeText={setApiKey}
            secureTextEntry={!showKey}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={health.llmConfigured ? '留空保持当前密钥，或粘贴新 Key 覆盖' : '粘贴你的 API Key（如 AIza... / sk-...）'}
            placeholderTextColor={colors.text3}
            style={[st.keyInput, { color: colors.text }]}
          />
          <Pressable
            onPress={() => setShowKey((v) => !v)}
            accessibilityLabel={showKey ? '隐藏密钥' : '显示密钥'}
            style={({ pressed }) => [st.eyeBtn, pressed && { opacity: 0.65 }]}
          >
            <Ionicons name={showKey ? 'eye-off-outline' : 'eye-outline'} size={17} color={colors.text2} />
          </Pressable>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>Base URL（兼容 /chat/completions）</Text>
        <TextInput
          testID="llm-base-url-input"
          value={baseUrl}
          onChangeText={setBaseUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
          placeholderTextColor={colors.text3}
          style={[g.input, { backgroundColor: colors.surface, color: colors.text }]}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>模型名称（Model）</Text>
        <TextInput
          testID="llm-model-input"
          value={model}
          onChangeText={setModel}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="gemini-2.5-flash / deepseek-chat / gpt-4o-mini"
          placeholderTextColor={colors.text3}
          style={[g.input, { backgroundColor: colors.surface, color: colors.text }]}
        />
      </View>

      {feedback ? (
        <View
          style={[
            st.feedbackPill,
            {
              backgroundColor: feedback.ok
                ? (isDark ? 'rgba(48,209,88,0.16)' : 'rgba(52,199,89,0.12)')
                : (isDark ? 'rgba(255,69,58,0.16)' : 'rgba(255,59,48,0.12)'),
            },
          ]}
          testID="llm-config-feedback"
        >
          <Ionicons name={feedback.ok ? 'checkmark-circle' : 'alert-circle'} size={15} color={feedback.ok ? colors.green : colors.danger} />
          <Text style={[type.caption, { color: feedback.ok ? colors.green : colors.danger, flex: 1, fontWeight: '500' }]}>
            {feedback.text}
          </Text>
        </View>
      ) : null}

      <View style={[g.hstack, { gap: 10 }]}>
        <Pressable
          testID="btn-llm-test"
          disabled={busy}
          onPress={() => { void onTest(); }}
          style={({ pressed }) => [
            st.cfgBtn,
            { backgroundColor: colors.surface },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={[type.subhead, { color: colors.text, fontWeight: '600' }]}>{busy ? '请稍候…' : '测试连通性'}</Text>
        </Pressable>
        <Pressable
          testID="btn-llm-save"
          disabled={busy}
          onPress={() => { void onSave(); }}
          style={({ pressed }) => [
            st.cfgBtn,
            { backgroundColor: colors.accent },
            pressed && { opacity: 0.78 },
          ]}
        >
          <Text style={[type.subhead, { color: colors.onAccent, fontWeight: '600' }]}>保存并生效</Text>
        </Pressable>
      </View>

      {health.llmConfigured ? (
        <View style={{ alignItems: 'flex-end' }}>
          <TextBtn danger label="清除已保存的 API Key" onPress={() => { void onClear(); }} />
        </View>
      ) : null}
    </View>
  );
}

export function Me({
  health,
  snapshotSource,
  historyCount,
  rulesCount,
  rolesCount,
  floatingEnabled = true,
  onToggleFloating,
  desktopPiPOpen = false,
  desktopPiPSupported = false,
  pipNotice,
  onLaunchDesktopPiP,
  onRefreshStatus,
  onOpenHealth,
  onOpenRecovery,
  onReplaySplash,
  onResetDemo,
  resetting,
  resetMsg,
}: {
  health: ServerHealth;
  snapshotSource?: string;
  historyCount: number;
  rulesCount: number;
  rolesCount: number;
  floatingEnabled?: boolean;
  onToggleFloating?: (next: boolean) => void;
  desktopPiPOpen?: boolean;
  desktopPiPSupported?: boolean;
  pipNotice?: string | null;
  onLaunchDesktopPiP?: () => void;
  onRefreshStatus: () => void;
  onOpenHealth: () => void;
  onOpenRecovery: () => void;
  onReplaySplash?: () => void;
  onResetDemo: () => void;
  resetting?: boolean;
  resetMsg?: string | null;
}) {
  const { isDark, colors, type, preference, setPreference } = useAppTheme();
  const [confirmReset, setConfirmReset] = useState(false);
  const sourceLabel = snapshotSource === 'shortcut' ? '快捷指令晨报' : snapshotSource === 'manual' ? '手动填写' : '演示快照';

  return (
    <View style={{ gap: 18 }} testID="me-screen">
      <View style={{ gap: 4 }}>
        <ContentArrival delay={0}><Text style={[st.eyebrow, { color: colors.text3 }]}>偏好与设置</Text></ContentArrival>
        <ContentArrival delay={40}><Text style={type.largeTitle}>我的</Text></ContentArrival>
        <ContentArrival delay={70}><Text style={[g.sub, { color: colors.text2 }]}>全应用深浅色调、服务诊断与演示环境控制</Text></ContentArrival>
      </View>

      <ContentArrival delay={95}>
        <Group title="界面外观与色调" footer="全应用所有页面与弹窗统一同步色调；默认以曜石黑为主。">
          <Row last>
            <View style={{ gap: 10 }}>
              <View style={st.roleRow}>
                <SettingSquircle
                  icon={isDark ? 'moon' : 'sunny'}
                  fg={colors.indigo}
                  bg={isDark ? 'rgba(125,122,255,0.20)' : 'rgba(88,86,214,0.12)'}
                />
                <Text style={[type.body, { flex: 1, fontWeight: '500' }]}>全局色调模式</Text>
              </View>
              <Segmented<AppearancePreference>
                items={[
                  { key: 'dark', label: '深色为主' },
                  { key: 'system', label: '跟随系统' },
                  { key: 'light', label: '浅色' },
                ]}
                value={preference}
                onChange={setPreference}
              />
            </View>
          </Row>
        </Group>
      </ContentArrival>

      <ContentArrival delay={112}>
        <Group
          title="悬浮伴侣与多模态能力"
          footer={pipNotice || '应用内悬浮胶囊可跨页面拖动与贴边吸附；在 Chrome / Edge 桌面端支持一键弹出置顶独立悬浮窗。'}
        >
          <Row>
            <View style={st.roleRow}>
              <SettingSquircle
                icon="radio-button-on"
                fg={colors.indigo}
                bg={isDark ? 'rgba(125,122,255,0.20)' : 'rgba(88,86,214,0.12)'}
              />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '500' }]}>应用内实时悬浮窗</Text>
                <Text style={type.caption}>随时拖动、展开专注计时与一句重排</Text>
              </View>
              <Switch
                testID="switch-floating-hud"
                value={floatingEnabled}
                onValueChange={(v) => onToggleFloating?.(v)}
                trackColor={{ false: colors.surface, true: colors.indigo }}
                thumbColor="#FFFFFF"
              />
            </View>
          </Row>
          <Row onPress={onLaunchDesktopPiP} testID="me-desktop-pip">
            <View style={st.roleRow}>
              <SettingSquircle
                icon="browsers"
                fg={desktopPiPOpen ? colors.green : colors.blue}
                bg={desktopPiPOpen
                  ? (isDark ? 'rgba(48,209,88,0.20)' : 'rgba(52,199,89,0.13)')
                  : (isDark ? 'rgba(10,132,255,0.20)' : 'rgba(0,122,255,0.12)')}
              />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '500' }]}>桌面独立置顶悬浮窗</Text>
                <Text style={type.caption}>
                  {desktopPiPOpen ? '正在桌面置顶运行' : desktopPiPSupported ? '支持 Document PiP，切出浏览器也可见' : '需 Chrome / Edge 桌面浏览器支持'}
                </Text>
              </View>
              <Text style={[type.subhead, { color: desktopPiPOpen ? colors.green : colors.blue, fontWeight: '600' }]}>
                {desktopPiPOpen ? '已开启' : '弹出 ›'}
              </Text>
            </View>
          </Row>
          <Row last>
            <View style={st.roleRow}>
              <SettingSquircle
                icon="eye-outline"
                fg={colors.text3}
                bg="rgba(142,142,147,0.14)"
              />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '500', color: colors.text2 }]}>视觉识别（识餐 / 识日程）</Text>
                <Text style={type.caption}>预留接口，当前暂未接入摄像头与视觉模型</Text>
              </View>
              <View style={[st.pendingBadge, { backgroundColor: colors.surface }]}>
                <Text style={[st.pendingBadgeTxt, { color: colors.text3 }]}>预留中</Text>
              </View>
            </View>
          </Row>
        </Group>
      </ContentArrival>

      <ContentArrival delay={125}>
        <Group
          title="模型 API Key 与连接状态"
          footer={API_BASE ? `后端地址：${API_BASE} · 密钥仅保存在本机后端 llm.config.json（不回传明文、不进 Git）。` : '未配置 EXPO_PUBLIC_API_BASE，当前运行在纯本地演示模式。'}
        >
          <Row>
            <View style={st.roleRow}>
              <SettingSquircle
                icon={health.online ? 'cloud-done' : 'cloud-offline'}
                fg={health.online ? colors.green : colors.text3}
                bg={health.online ? (isDark ? 'rgba(48,209,88,0.20)' : 'rgba(52,199,89,0.13)') : 'rgba(142,142,147,0.14)'}
              />
              <Text style={[type.body, { flex: 1, fontWeight: '500' }]}>后端服务</Text>
              <View style={st.statusDotRow}>
                <View style={[st.dot, { backgroundColor: health.online ? colors.green : colors.orange }]} />
                <Text style={[type.subhead, { color: health.online ? colors.text : colors.text2 }]} testID="me-server-status">
                  {API_BASE ? (health.online ? `在线 v${health.version ?? '0.3'}` : '本地兜底') : '离线模式'}
                </Text>
              </View>
            </View>
          </Row>
          <Row>
            <View style={st.roleRow}>
              <SettingSquircle
                icon="key"
                fg={health.llmConfigured ? colors.green : colors.orange}
                bg={health.llmConfigured
                  ? (isDark ? 'rgba(48,209,88,0.20)' : 'rgba(52,199,89,0.13)')
                  : (isDark ? 'rgba(255,159,10,0.20)' : 'rgba(255,149,0,0.13)')}
              />
              <Text style={[type.body, { flex: 1, fontWeight: '500' }]}>真实对话模型</Text>
              <Text style={[type.subhead, { color: health.llmConfigured ? colors.green : colors.orange, fontWeight: '600' }]} testID="me-llm-status">
                {health.llmConfigured ? `已接入 (${health.model ?? 'LLM'})` : '未配置 Key'}
              </Text>
            </View>
          </Row>
          <Row>
            <LlmKeyConfigCard health={health} onSaved={onRefreshStatus} />
          </Row>
          <Row last onPress={onRefreshStatus} testID="btn-refresh-status">
            <View style={st.roleRow}>
              <SettingSquircle icon="refresh" fg={colors.blue} bg={isDark ? 'rgba(10,132,255,0.20)' : 'rgba(0,122,255,0.12)'} />
              <Text style={[type.body, { flex: 1, fontWeight: '500', color: colors.blue }]}>重新检测连接状态</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.text3} />
            </View>
          </Row>
        </Group>
      </ContentArrival>

      <ContentArrival delay={165}>
        <Group title="健康与快捷功能">
          <Row onPress={onOpenHealth} testID="me-open-health">
            <View style={st.roleRow}>
              <SettingSquircle icon="heart" fg={colors.pink} bg={isDark ? 'rgba(255,55,95,0.20)' : 'rgba(255,55,95,0.12)'} />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '500' }]}>健康详情与晨报导入</Text>
                <Text style={type.caption}>{sourceLabel} · 累计 {historyCount} 天记录</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.text3} />
            </View>
          </Row>
          <Row onPress={onOpenRecovery} testID="me-open-recovery">
            <View style={st.roleRow}>
              <SettingSquircle icon="moon" fg={colors.indigo} bg={isDark ? 'rgba(125,122,255,0.20)' : 'rgba(88,86,214,0.12)'} />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '500' }]}>睡眠与恢复专门对话</Text>
                <Text style={type.caption}>含早/晚三套交互示例与文献依据</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.text3} />
            </View>
          </Row>
          <Row last>
            <View style={st.roleRow}>
              <SettingSquircle icon="layers" fg={colors.teal} bg={isDark ? 'rgba(100,210,255,0.20)' : 'rgba(50,173,230,0.13)'} />
              <Text style={[type.body, { flex: 1, fontWeight: '500' }]}>在岗秘书与偏好统计</Text>
              <Text style={type.caption}>{rolesCount} 位在岗 · {rulesCount} 条习惯</Text>
            </View>
          </Row>
        </Group>
      </ContentArrival>

      <ContentArrival delay={205}>
        <Group title="演示环境控制" footer="重置将清空服务端与本机的已学习惯、新招秘书及健康历史记录，恢复出厂演示状态。">
          {onReplaySplash ? (
            <Row onPress={onReplaySplash} testID="btn-replay-splash">
              <View style={st.roleRow}>
                <SettingSquircle icon="sparkles" fg={colors.indigo} bg={isDark ? 'rgba(217,119,87,0.20)' : 'rgba(201,100,66,0.12)'} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.body, { fontWeight: '500' }]}>重播开屏入场动画</Text>
                  <Text style={type.caption}>体验轻旋小花揭晓今日状态签</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.text3} />
              </View>
            </Row>
          ) : null}
          <Row last>
            <View style={st.roleRow}>
              <SettingSquircle icon="reload" fg={colors.danger} bg={isDark ? 'rgba(255,69,58,0.20)' : 'rgba(255,59,48,0.11)'} />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '500' }]}>重置演示数据</Text>
                {resetMsg ? <Text style={[type.caption, { color: colors.green }]} testID="me-reset-msg">{resetMsg}</Text> : null}
              </View>
              {confirmReset ? (
                <View style={[g.hstack, { gap: 12 }]}>
                  <TextBtn muted label="取消" onPress={() => setConfirmReset(false)} />
                  <TextBtn
                    danger
                    testID="btn-demo-reset-confirm"
                    label={resetting ? '重置中…' : '确认重置'}
                    onPress={() => {
                      if (resetting) return;
                      setConfirmReset(false);
                      onResetDemo();
                    }}
                  />
                </View>
              ) : (
                <TextBtn danger testID="btn-demo-reset" label="一键重置" onPress={() => setConfirmReset(true)} />
              )}
            </View>
          </Row>
        </Group>
      </ContentArrival>

      <ContentArrival delay={240}>
        <Group title="隐私与能力说明">
          <Row>
            <Text style={[type.body, { fontWeight: '500' }]}>Apple 健康 / 日历</Text>
            <Text style={type.caption}>尚未接入原生直连，支持快捷指令晨报解析与手动记录，绝不伪造授权数据。</Text>
          </Row>
          <Row last>
            <Text style={[type.body, { fontWeight: '500' }]}>安全声明</Text>
            <Text style={type.caption}>非医疗诊断工具；不承诺减重效果；所有个人记录仅保存在本机与你配置的后端。</Text>
          </Row>
        </Group>
      </ContentArrival>
    </View>
  );
}

type HireProps = {
  step: 1 | 2 | 3;
  setStep: (s: 1 | 2 | 3) => void;
  need: string;
  setNeed: (n: string) => void;
  preview: RolePreview | null;
  error: string | null;
  busy: boolean;
  onPreview: () => void;
  onConfirm: () => void;
};

export function HireFooter({ step, setStep, need, preview, error, busy, onPreview, onConfirm }: HireProps) {
  if (step === 1) return <PrimaryButton testID="btn-hire-preview" label="生成角色预览" loading={busy} disabled={!need.trim()} onPress={onPreview} />;
  if (step === 2) return preview && !error ? <PrimaryButton testID="btn-hire-next" label="下一步" onPress={() => setStep(3)} /> : <SecondaryButton label="修改需求描述" onPress={() => setStep(1)} />;
  return <PrimaryButton testID="btn-hire-confirm" label="确认上岗" loading={busy} onPress={onConfirm} />;
}

export function HireFlow({ step, need, setNeed, preview, error }: HireProps) {
  const { colors, type } = useAppTheme();
  const steps = ['提需求', '审边界', '上岗'];
  return (
    <View style={{ gap: 20 }} testID="hire-panel">
      <ContentArrival style={{ gap: 4 }}>
        <Text style={[st.eyebrow, { color: colors.text3 }]}>RECRUIT SPECIALIST</Text>
        <Text style={type.largeTitle}>扩编新秘书</Text>
      </ContentArrival>

      <ContentArrival delay={60} style={[g.hstack, { gap: 8 }]} testID="hire-steps">
        {steps.map((t, i) => {
          const n = i + 1;
          const active = n === step;
          const done = n < step;
          return (
            <React.Fragment key={t}>
              <View
                style={[
                  st.stepCircle,
                  { backgroundColor: colors.surface },
                  done && { backgroundColor: colors.green },
                  active && { backgroundColor: colors.accent },
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={13} color="#fff" />
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '700', color: active ? colors.onAccent : colors.text3 }}>{n}</Text>
                )}
              </View>
              <Text style={[type.subhead, { fontWeight: active ? '600' : '500', color: active || done ? colors.text : colors.text3 }]}>
                {t}
              </Text>
              {n < 3 ? <View style={{ flex: 1, height: 1, backgroundColor: colors.hairline }} /> : null}
            </React.Fragment>
          );
        })}
      </ContentArrival>

      {step === 1 ? (
        <ContentArrival delay={100}>
          <Group title="用一句话描述你想盯的事" footer="按受控安全模板匹配；医疗诊断、减重承诺与投资理财需求将被直接拦截。">
            <Row last>
              <TextInput
                testID="hire-input"
                value={need}
                onChangeText={setNeed}
                placeholder="例如：这周钱有点紧 / 提醒我每天补水"
                placeholderTextColor={colors.text3}
                style={[g.input, { backgroundColor: colors.surface, color: colors.text }]}
              />
              <View style={{ marginTop: 10, gap: 6 }}>
                <Text style={type.caption}>点击可快速填入示例：</Text>
                <View style={[g.hstack, { flexWrap: 'wrap', gap: 8 }]}>
                  {['这周钱紧', '提醒我每天补水'].map((sample) => (
                    <Chip key={sample} label={sample} on={need === sample} onPress={() => setNeed(sample)} testID={`hire-sample-${sample}`} />
                  ))}
                </View>
              </View>
            </Row>
          </Group>
        </ContentArrival>
      ) : null}

      {step >= 2 ? (
        <ContentArrival delay={80}>
          <Group title={`你的需求：「${need}」`} testID="hire-preview">
            {error ? (
              <Row last>
                <View style={[g.hstack, { gap: 8 }]}>
                  <Ionicons name="shield-half-outline" size={18} color={colors.danger} />
                  <Text style={[type.body, { color: colors.text, flex: 1 }]} testID="hire-error">{error}</Text>
                </View>
              </Row>
            ) : preview ? (
              <>
                <Row>
                  <View style={[g.hstack, { gap: 10 }]}>
                    <RoleIcon id={preview.id} size={20} />
                    <View>
                      <Text style={[type.body, { fontWeight: '700' }]}>{preview.name}</Text>
                      <Text style={type.caption}>待上岗专职秘书</Text>
                    </View>
                  </View>
                </Row>
                <Row>
                  <Text style={type.caption}>职责范围</Text>
                  <Text style={type.body}>{preview.duty}</Text>
                </Row>
                <Row last={!preview.state_fields?.length}>
                  <Text style={type.caption}>明确不做（安全红线）</Text>
                  <Text style={[type.body, { fontWeight: '600' }]}>{preview.not_do}</Text>
                </Row>
                {preview.state_fields?.length ? (
                  <Row last>
                    <Text style={type.caption}>在「今日」面板新增指标</Text>
                    <Text style={[type.body, { color: colors.blue, fontWeight: '500' }]}>
                      {preview.state_fields.map((f) => f.label).join('、')}
                    </Text>
                  </Row>
                ) : null}
              </>
            ) : null}
          </Group>
        </ContentArrival>
      ) : null}

      {step === 3 ? (
        <ContentArrival delay={120}>
          <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="checkmark-circle" size={20} color={colors.green} />
            <Text style={[g.sub, { color: colors.text2, flex: 1 }]}>
              确认后，这位秘书会立即加入秘书团并出现在今日交接班卡上；你随时可以在详情页停用它。
            </Text>
          </Card>
        </ContentArrival>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  eyebrow: { fontSize: 11.5, fontWeight: '700', letterSpacing: 1.1 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  squircle: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  pendingBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pendingBadgeTxt: { fontSize: 11, fontWeight: '500' },
  countBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  countBadgeTxt: { fontSize: 11, fontWeight: '600' },
  boundaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
  },
  statusDotRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 12,
    paddingRight: 4,
    height: 44,
  },
  keyInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  eyeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 11,
  },
  cfgBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
