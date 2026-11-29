/**
 * VoiceRecorder — Inspired by Jakub Antalik's "Voice UI Library":
 * Matte warm-dark floating voice card with a state-reactive multicolor pixel-dot
 * equalizer anchored flush along the bottom inner edge (Idle / Listening / Thinking),
 * live streaming transcription text, and clean circular bottom controls.
 */
import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { API_BASE } from '../config';
import { useReduceMotion } from '../talk/Drops';
import { Tap } from '../talk/press';
import { FONT_BODY, FONT_SERIF, useAppTheme } from '../theme/tokens';
import { VoiceBubble } from './VoiceBubble';

const LIMIT_MS = 60_000;

type EqMode = 'idle' | 'listening' | 'thinking';

const LISTENING_PALETTE = ['#F5A623', '#D97757', '#FF6B6B', '#E06C9F', '#7D7AFF', '#56CCF2'];
const THINKING_PALETTE = ['#52C48A', '#38B2AC', '#4FD1C5', '#64D2FF', '#7BA3B8', '#6FA37A'];
const IDLE_PALETTE = ['#D97757', '#E2A052', '#ABA59B', '#7BA3B8', '#D97757', '#E2A052'];

const COLS = 28;
const ROWS = 8;

const PixelEqualizer = memo(function PixelEqualizer({
  mode,
  reduceMotion,
}: {
  mode: EqMode;
  reduceMotion: boolean;
}) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const ms = mode === 'listening' ? 75 : mode === 'thinking' ? 95 : 180;
    const id = setInterval(() => setTick((t) => (t + 1) % 10000), ms);
    return () => clearInterval(id);
  }, [mode, reduceMotion]);

  const palette = mode === 'listening' ? LISTENING_PALETTE : mode === 'thinking' ? THINKING_PALETTE : IDLE_PALETTE;
  const phase = tick * (mode === 'listening' ? 0.34 : mode === 'thinking' ? 0.24 : 0.14);

  const cellW = 12;
  const cellH = 8.5;
  const svgW = COLS * cellW;
  const svgH = ROWS * cellH;
  const dotW = 6.5;
  const dotH = 5.2;

  const rects: React.ReactNode[] = [];
  for (let c = 0; c < COLS; c += 1) {
    const normX = c / (COLS - 1);
    // Multi-peak organic envelope across the bottom edge
    const centerBell = Math.sin(normX * Math.PI);
    let heightNorm: number;
    if (mode === 'listening') {
      const w1 = Math.sin(normX * 7.2 + phase) * 0.5 + 0.5;
      const w2 = Math.cos(normX * 13.5 - phase * 1.35) * 0.5 + 0.5;
      const w3 = Math.sin(normX * 3.8 + phase * 0.7) * 0.5 + 0.5;
      heightNorm = (0.20 + (w1 * 0.42 + w2 * 0.34 + w3 * 0.24) * 0.80) * (0.45 + 0.55 * centerBell);
    } else if (mode === 'thinking') {
      const shimmer = Math.sin(normX * 6.0 - phase * 1.1) * 0.5 + 0.5;
      heightNorm = (0.16 + shimmer * 0.42) * (0.55 + 0.45 * centerBell);
    } else {
      const calm = Math.sin(normX * 5.0 + phase) * 0.5 + 0.5;
      heightNorm = (0.10 + calm * 0.20) * (0.5 + 0.5 * centerBell);
    }

    const activeRows = Math.max(1, Math.min(ROWS, Math.round(heightNorm * ROWS)));
    const color = palette[Math.floor(normX * palette.length) % palette.length];

    for (let r = 0; r < activeRows; r += 1) {
      // r = 0 is flush at bottom edge, rising upward
      const y = svgH - (r + 1) * cellH + 1.5;
      const x = c * cellW + (cellW - dotW) / 2;
      const verticalFade = Math.max(0.18, 1 - (r / Math.max(1, activeRows)) * 0.78);
      const isHotBase = r === 0 && mode === 'listening' && activeRows >= 5;
      rects.push(
        <Rect
          key={`${c}-${r}`}
          x={x}
          y={y}
          width={dotW}
          height={dotH}
          rx={1.5}
          fill={isHotBase ? '#FFF5EB' : color}
          opacity={Number(verticalFade.toFixed(2))}
        />,
      );
    }
  }

  return (
    <View style={s.eqWrap} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} preserveAspectRatio="none">
        {rects}
      </Svg>
    </View>
  );
});

type WebSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getWebSpeechCtor(): (new () => WebSpeechRecognition) | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => WebSpeechRecognition; webkitSpeechRecognition?: new () => WebSpeechRecognition };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceRecorder({ visible, onClose, onUseTranscript }: { visible: boolean; onClose: () => void; onUseTranscript?: (text: string) => void }) {
  const { isDark, colors } = useAppTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const status = useAudioRecorderState(recorder, 250);
  const player = useAudioPlayer(null);
  const reduced = useReduceMotion();
  const [uri, setUri] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const starting = useRef(false);
  const recording = useRef(false);
  const stopping = useRef(false);
  const mounted = useRef(true);
  const allowed = useRef(false);
  const recognition = useRef<WebSpeechRecognition | null>(null);
  const webSpeechSupported = Boolean(getWebSpeechCtor());

  const stopSpeech = useCallback(() => {
    try { recognition.current?.stop(); } catch { /* ignore */ }
    recognition.current = null;
  }, []);

  const stop = useCallback(async () => {
    stopSpeech();
    if (!recording.current) return;
    recording.current = false;
    stopping.current = true;
    if (mounted.current) setBusy(true);
    try {
      await recorder.stop();
      if (mounted.current) setUri(recorder.uri);
    } catch {
      if (mounted.current) setError('录音未能保存，请重新试一次。');
    } finally {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      stopping.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [recorder, stopSpeech]);

  const start = useCallback(async () => {
    if (starting.current || stopping.current || recording.current || !visible) return;
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
    allowed.current = true;
    starting.current = true;
    setBusy(true); setError(''); setUri(null); setTranscript('');
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!mounted.current || !allowed.current) return;
      if (!permission.granted) throw new Error('麦克风权限未开启，请在系统设置中允许访问。');
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      if (!mounted.current || !allowed.current) { await setAudioModeAsync({ allowsRecording: false }); return; }
      await recorder.prepareToRecordAsync();
      if (!mounted.current || !allowed.current) {
        await recorder.stop().catch(() => {});
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      player.pause();
      recorder.record();
      recording.current = true;
      const SpeechCtor = getWebSpeechCtor();
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.lang = 'zh-CN';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            if (!mounted.current) return;
            const chunks: string[] = [];
            for (let i = 0; i < ev.results.length; i += 1) {
              const part = ev.results[i]?.[0]?.transcript;
              if (part) chunks.push(part);
            }
            setTranscript(chunks.join('').trim());
          };
          rec.onerror = () => {};
          rec.start();
          recognition.current = rec;
        } catch { /* ignore */ }
      }
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : '无法开始录音，请重试。');
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [recorder, player, visible]);

  const transcribeServer = async () => {
    if (!uri || transcribing || !API_BASE) return;
    setTranscribing(true); setError('');
    try {
      let base64 = '';
      let mime = 'audio/m4a';
      if (Platform.OS === 'web') {
        const res = await fetch(uri);
        const blob = await res.blob();
        mime = blob.type || 'audio/webm';
        base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      } else {
        base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      }
      const response = await fetch(`${API_BASE}/v1/voice/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio_base64: base64, mime_type: mime }),
      });
      const data = await response.json().catch(() => ({})) as { text?: string; message?: string };
      if (!response.ok || !data.text) {
        setError(data.message || '语音转写暂不可用，请直接打字输入。');
        return;
      }
      setTranscript(data.text);
    } catch {
      setError('无法连接语音转写服务，请直接打字输入。');
    } finally {
      setTranscribing(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; allowed.current = false; if (recording.current) void stop(); else stopSpeech(); };
  }, [stop, stopSpeech]);
  useEffect(() => {
    allowed.current = visible;
    const timer = setTimeout(() => { if (visible) void start(); else void stop(); }, 0);
    return () => { clearTimeout(timer); allowed.current = false; };
  }, [visible, start, stop]);
  useEffect(() => {
    if (!visible || !status.isRecording) return;
    const timer = setTimeout(() => { void stop(); }, Math.max(0, LIMIT_MS - status.durationMillis));
    return () => clearTimeout(timer);
  }, [visible, status.isRecording, status.durationMillis, stop]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state !== 'active') { allowed.current = false; void stop(); } });
    return () => sub.remove();
  }, [stop]);

  const close = () => { allowed.current = false; void stop(); player.pause(); onClose(); };
  const replay = () => { if (!uri) return; player.replace(uri); player.play(); };
  const sendTranscript = () => {
    const text = transcript.trim();
    if (!text || !onUseTranscript) return;
    allowed.current = false;
    void stop();
    player.pause();
    onUseTranscript(text);
    onClose();
  };

  const eqMode: EqMode = transcribing || busy ? 'thinking' : status.isRecording ? 'listening' : 'idle';
  const secs = Math.floor(status.durationMillis / 1000);
  const statusText = error
    ? error
    : busy
      ? '正在准备麦克风…'
      : transcribing
        ? 'Thinking · 正在转写语音…'
        : status.isRecording
          ? `Listening · 正在聆听 ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
          : uri
            ? '录音已完成，可以发送或试听'
            : '轻点麦克风开始说话';

  const noteText = webSpeechSupported
    ? '浏览器实时转文字已就绪，说完直接发给 Jarvis'
    : '支持本地录音回放，服务端配好 ASR 密钥后可转写文字';

  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={close} testID="voice-recorder-modal">
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="关闭录音" />
        <View
          style={[
            s.panel,
            {
              backgroundColor: isDark ? '#1A1918' : '#242320',
              borderColor: 'rgba(243, 239, 232, 0.14)',
            },
          ]}
        >
          {/* Top-left Muted State Label (Voice UI Library signature) */}
          <View style={s.topRow}>
            <View style={s.statusRow}>
              <VoiceBubble size={24} mood={eqMode === 'listening' ? 'listening' : eqMode === 'thinking' ? 'thinking' : 'idle'} active={eqMode !== 'idle'} reduceMotion={reduced} />
              <Text style={s.statusLabel} testID="voice-recording-state" numberOfLines={1}>
                {statusText}
              </Text>
            </View>
          </View>

          {/* Centered Live Streaming Transcription */}
          <View style={s.transcriptStage}>
            {transcript ? (
              <Text style={s.transcriptLive} testID="voice-transcript">
                {transcript}
              </Text>
            ) : (
              <Text style={s.transcriptPlaceholder}>
                {status.isRecording ? '你说，我在听…' : noteText}
              </Text>
            )}
          </View>

          {/* Bottom Control Row floating cleanly above the Pixel Equalizer */}
          <View style={s.controlBar}>
            <View style={s.leftControls}>
              <View style={s.agentBadge}>
                <Text style={s.agentBadgeTxt}>Jarvis 语音</Text>
              </View>
              {uri ? (
                <Tap style={s.circleBtn} onPress={replay} accessibilityLabel="试听录音" testID="voice-play">
                  <Ionicons name="play" size={16} color="#F3EFE8" />
                </Tap>
              ) : null}
              {!status.isRecording && uri && !transcript && API_BASE ? (
                <Tap style={s.pillAction} disabled={transcribing} onPress={() => { void transcribeServer(); }} testID="voice-transcribe">
                  <Text style={s.pillActionTxt}>{transcribing ? '转写中' : '转文字'}</Text>
                </Tap>
              ) : null}
            </View>

            <View style={s.rightControls}>
              {!status.isRecording && transcript && onUseTranscript ? (
                <Tap
                  style={[s.sendPill, { backgroundColor: colors.accent }]}
                  onPress={sendTranscript}
                  accessibilityLabel="发给 Jarvis"
                  testID="voice-send-transcript"
                >
                  <Ionicons name="arrow-up" size={16} color="#FFFFFF" />
                  <Text style={s.sendPillTxt}>发送</Text>
                </Tap>
              ) : (
                <Tap
                  style={[
                    s.micCircle,
                    { backgroundColor: status.isRecording ? '#D97757' : '#32302B' },
                  ]}
                  disabled={busy}
                  onPress={() => { if (recording.current) void stop(); else void start(); }}
                  accessibilityLabel={status.isRecording ? '结束录音' : '开始录音'}
                  testID="voice-record-toggle"
                >
                  <Ionicons name={status.isRecording ? 'stop' : 'mic'} size={18} color="#FFFFFF" />
                </Tap>
              )}
              <Tap style={s.circleBtn} onPress={close} accessibilityLabel="关闭录音">
                <Ionicons name="close" size={18} color="#ABA59B" />
              </Tap>
            </View>
          </View>

          {/* Flush Bottom Multicolor Pixel-Dot Equalizer */}
          <PixelEqualizer mode={eqMode} reduceMotion={reduced} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(10, 9, 8, 0.68)',
    padding: 14,
    paddingBottom: 28,
  },
  panel: {
    borderRadius: 28,
    borderWidth: 1,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.58)',
  },
  topRow: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 6,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusLabel: {
    fontFamily: FONT_BODY,
    fontSize: 13.5,
    fontWeight: '500',
    color: '#ABA59B',
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  transcriptStage: {
    minHeight: 112,
    paddingHorizontal: 22,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  transcriptLive: {
    fontFamily: FONT_SERIF,
    fontSize: 21,
    lineHeight: 30,
    color: '#F3EFE8',
    textAlign: 'center',
  },
  transcriptPlaceholder: {
    fontFamily: FONT_BODY,
    fontSize: 15,
    lineHeight: 22,
    color: '#7C776E',
    textAlign: 'center',
  },
  controlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 10,
    zIndex: 4,
  },
  leftControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rightControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  agentBadge: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: '#2B2925',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(243, 239, 232, 0.10)',
    justifyContent: 'center',
  },
  agentBadgeTxt: { fontFamily: FONT_BODY, fontSize: 13, fontWeight: '500', color: '#D6D0C6' },
  pillAction: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#2B2925',
    justifyContent: 'center',
  },
  pillActionTxt: { fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: '600', color: '#F3EFE8' },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2B2925',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 16px rgba(217, 119, 87, 0.35)',
  },
  sendPill: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sendPillTxt: { fontFamily: FONT_BODY, fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  eqWrap: {
    width: '100%',
    height: 68,
    paddingHorizontal: 4,
    justifyContent: 'flex-end',
  },
});
