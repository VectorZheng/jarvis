import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView, BlurView } from 'expo-blur';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { ConversationGlassContext } from '../recovery/ConversationMotion';
import { hap } from '../talk/haptics';
import { AFTERNOON_HOME_THEME, type HomeTheme } from '../theme/homeTheme';
import { useSettledHeight } from './useSettledHeight';

const PEEK = 38;
const SPRING = { damping: 28, stiffness: 250, mass: 0.88 };

type Props = {
  reduceMotion: boolean;
  active?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  renderBackground: (reveal: ReturnType<typeof Gesture.Pan>, open: () => void) => React.ReactNode;
  children: React.ReactNode;
  footer: (close: () => void, blurTarget: React.RefObject<View | null>) => React.ReactNode;
  footerInset: number;
  scrollRef?: React.RefObject<ScrollView | null>;
  theme?: HomeTheme;
};

/** Apple iOS-style frosted bottom sheet with direct gesture tracking and spring release. */
export function GlassSheet({
  reduceMotion,
  active = true,
  onExpandedChange,
  renderBackground,
  children,
  footer,
  footerInset,
  scrollRef,
  theme = AFTERNOON_HOME_THEME,
}: Props) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const peek = PEEK;
  const [height, measureHeight] = useSettledHeight(window.height);
  const [expanded, setExpanded] = useState(false);
  const [footerHeight, setFooterHeight] = useState(footerInset);
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const [headerHeight, setHeaderHeight] = useState(peek + 76);
  const [gestureActive, setGestureActive] = useState(false);
  const backgroundRef = useRef<View>(null);
  const contentRef = useRef<View>(null);
  const blurTarget = useRef<View>(null);
  const footerBlurTarget = useRef<View>(null);
  const progress = useSharedValue(0);
  const origin = useSharedValue(0);
  const dragging = useSharedValue(false);
  const lastDragEnded = useSharedValue(0);

  const sheetHeight = Math.min(
    height - Math.max(insets.top + 16, 48),
    Math.max(320, contentHeight === null ? height * 0.78 : headerHeight + contentHeight + 28 + footerHeight),
  );
  const hiddenTranslateY = sheetHeight + 12;

  const markExpanded = useCallback((open: boolean) => {
    setExpanded(open);
    setGestureActive(false);
  }, []);

  const prepareDrag = useCallback(() => {
    Keyboard.dismiss();
    setExpanded(true);
    setGestureActive(true);
  }, []);

  const settle = useCallback((open: boolean, velocity = 0) => {
    'worklet';
    progress.set(
      reduceMotion
        ? (open ? 1 : 0)
        : withSpring(open ? 1 : 0, { ...SPRING, velocity: -velocity / Math.max(1, sheetHeight) }),
    );
    dragging.set(false);
    runOnJS(markExpanded)(open);
  }, [dragging, markExpanded, progress, reduceMotion, sheetHeight]);

  const toggle = useCallback(() => {
    if (Date.now() - lastDragEnded.get() < 150) return;
    Keyboard.dismiss();
    hap.selection();
    settle(!expanded);
  }, [expanded, lastDragEnded, settle]);

  const open = useCallback(() => { Keyboard.dismiss(); hap.light(); settle(true); }, [settle]);
  const close = useCallback(() => { settle(false); }, [settle]);

  useEffect(() => {
    if (!expanded) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    if (Platform.OS !== 'web') return () => subscription.remove();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    globalThis.addEventListener('keydown', escape);
    return () => { subscription.remove(); globalThis.removeEventListener('keydown', escape); };
  }, [close, expanded]);

  const sheetOpen = expanded && active;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const background = backgroundRef.current as unknown as HTMLElement | null;
    const content = contentRef.current as unknown as HTMLElement | null;
    if (background) background.inert = sheetOpen && !gestureActive;
    if (content) content.inert = !sheetOpen;
  }, [sheetOpen, gestureActive]);

  useEffect(() => { onExpandedChange?.(sheetOpen); }, [sheetOpen, onExpandedChange]);
  useEffect(() => {
    if (!active) { cancelAnimation(progress); progress.set(0); cancelAnimation(origin); }
  }, [active, origin, progress]);

  const makePan = useCallback((revealOnly: boolean) => {
    const span = Math.max(1, sheetHeight);
    const pan = Gesture.Pan().activeOffsetY(revealOnly ? -10 : [-8, 8]).failOffsetX([-28, 28]);
    if (revealOnly) pan.failOffsetY(14);
    return pan
      .onStart(() => {
        'worklet';
        cancelAnimation(progress);
        origin.set(progress.get());
        dragging.set(true);
        runOnJS(prepareDrag)();
      })
      .onUpdate((event) => {
        'worklet';
        const next = origin.get() - event.translationY / span;
        progress.set(next < 0 ? Math.max(-0.06, next * 0.14) : next > 1 ? Math.min(1.06, 1 + (next - 1) * 0.14) : next);
      })
      .onEnd((event) => {
        'worklet';
        lastDragEnded.set(Date.now());
        const projected = progress.get() - (event.velocityY * 0.16) / span;
        settle(projected > 0.36, event.velocityY);
      })
      .onFinalize((_, success) => {
        'worklet';
        if (!success && dragging.get()) settle(progress.get() > 0.36);
      });
  }, [dragging, lastDragEnded, origin, prepareDrag, progress, settle, sheetHeight]);

  const reveal = useMemo(() => makePan(true), [makePan]);
  const pan = useMemo(() => makePan(false), [makePan]);
  const dark = theme.mode !== 'light';

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hiddenTranslateY * (1 - progress.get()) }],
  }));
  const shadeStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, progress.get())) * (dark ? 0.36 : 0.18),
  }));
  const backgroundStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - Math.max(0, Math.min(1, progress.get())) * 0.03 }],
  }));

  return (
    <View style={st.root} onLayout={measureHeight}>
      <BlurTargetView ref={blurTarget} style={st.fill}>
        <Animated.View
          ref={backgroundRef}
          style={[st.fill, backgroundStyle]}
          accessibilityElementsHidden={expanded}
          importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
        >
          {renderBackground(reveal, open)}
        </Animated.View>
      </BlurTargetView>

      <Animated.View
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        pointerEvents={expanded ? 'auto' : 'none'}
        style={[StyleSheet.absoluteFill, st.shade, shadeStyle]}
      >
        <Pressable
          style={st.fill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="收起详情"
          testID="home-sheet-backdrop"
          tabIndex={expanded ? 0 : -1}
        />
      </Animated.View>

      <Animated.View
        pointerEvents={expanded || gestureActive ? 'auto' : 'none'}
        style={[st.sheet, { height: sheetHeight }, sheetStyle]}
        testID="home-sheet"
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {expanded && active ? (
            <BlurView
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              intensity={78}
              tint={dark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
              testID="home-sheet-glass"
            />
          ) : null}
          <View
            style={[
              StyleSheet.absoluteFill,
              st.tint,
              dark
                ? {
                    backgroundColor: theme.mode === 'dim' ? 'rgba(32, 34, 44, 0.86)' : 'rgba(18, 20, 28, 0.90)',
                    borderColor: 'rgba(255, 255, 255, 0.14)',
                  }
                : null,
            ]}
          />
        </View>

        <GestureDetector gesture={pan}>
          <Animated.View
            testID="home-sheet-drag"
            onLayout={(event) => {
              const next = Math.round(event.nativeEvent.layout.height);
              setHeaderHeight((previous) => (Math.abs(previous - next) > 1 ? next : previous));
            }}
            style={[st.dragArea, Platform.OS === 'web' && ({ touchAction: 'none' } as never)]}
          >
            <Pressable
              onPress={toggle}
              testID="home-sheet-toggle"
              accessibilityRole="button"
              accessibilityLabel={expanded ? '收起详情' : '展开详情，也可以向上滑动'}
              accessibilityState={{ expanded }}
              style={st.handleHit}
            >
              <View style={[st.handle, dark && { backgroundColor: 'rgba(255,255,255,0.28)' }]} />
            </Pressable>
            <View style={st.titleRow} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}>
              <View>
                <Text style={[st.title, { color: dark ? '#F5F5F7' : '#1C1C1E' }]}>今日建议与对话</Text>
                <Text style={[st.subtitle, { color: dark ? 'rgba(235,235,245,0.62)' : '#8E8E93' }]}>结合状态调整节奏，随时继续聊</Text>
              </View>
              <Pressable
                onPress={close}
                testID="home-sheet-close"
                accessibilityLabel="收起详情"
                accessibilityRole="button"
                tabIndex={expanded ? 0 : -1}
                style={[st.close, dark && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
              >
                <Ionicons name="chevron-down" size={19} color={dark ? '#EBEBF5' : '#636366'} />
              </Pressable>
            </View>
          </Animated.View>
        </GestureDetector>

        <View
          ref={contentRef}
          style={st.fill}
          pointerEvents={expanded ? 'auto' : 'none'}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        >
          <BlurTargetView ref={footerBlurTarget} style={st.fill}>
            <ScrollView
              ref={scrollRef}
              style={st.fill}
              contentContainerStyle={[st.content, { paddingBottom: 28 + footerHeight }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              testID="home-sheet-content"
            >
              <View
                onLayout={(event) => {
                  const next = Math.round(event.nativeEvent.layout.height);
                  setContentHeight((previous) => (previous === null || Math.abs(previous - next) > 1 ? next : previous));
                }}
              >
                <ConversationGlassContext.Provider value={blurTarget}>{children}</ConversationGlassContext.Provider>
              </View>
            </ScrollView>
          </BlurTargetView>
          {expanded ? (
            <View
              style={[st.footer, { paddingBottom: footerInset }]}
              onLayout={(event) => {
                const next = Math.round(event.nativeEvent.layout.height);
                setFooterHeight((previous) => (Math.abs(previous - next) > 1 ? next : previous));
              }}
              pointerEvents="box-none"
            >
              {footer(close, footerBlurTarget)}
            </View>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
  shade: { backgroundColor: '#0F172A' },
  sheet: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
    boxShadow: '0 -8px 36px rgba(15, 23, 42, 0.14)',
  },
  tint: {
    backgroundColor: 'rgba(248, 249, 252, 0.86)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  dragArea: { paddingHorizontal: 20 },
  handleHit: { height: PEEK, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 36, height: 4.5, borderRadius: 3, backgroundColor: 'rgba(60, 60, 67, 0.22)' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 16 },
  title: { fontSize: 22, letterSpacing: -0.5, fontWeight: '700', color: '#1C1C1E' },
  subtitle: { fontSize: 12.5, color: '#8E8E93', marginTop: 3 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(118, 118, 128, 0.12)' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  content: { paddingHorizontal: 18, paddingBottom: 24 },
});
