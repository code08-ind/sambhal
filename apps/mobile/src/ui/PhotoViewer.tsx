// A picture over the whole screen: two fingers or a double tap to look closer, one finger to move
// about, Back or the cross to close.
import { Image } from 'expo-image';
import { useState } from 'react';
import { Dimensions, type GestureResponderEvent, Modal, PanResponder, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { IconButton } from './IconButton';
import { X } from './icons';
import { useUi } from './useUi';

const MAX = 4;
const DOUBLE_TAP_MS = 280;

const spread = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

function useZoom() {
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const [responder] = useState(() => {
    // Where the fingers' last move ended, and where this one began
    const at = { scale: 1, x: 0, y: 0 };
    const from = { scale: 1, x: 0, y: 0, spread: 0, dx: 0, dy: 0 };
    let tapped = 0;
    /** Never further than the picture's edge: it can't be lost off the screen */
    const within = (v: number, side: 'width' | 'height') => {
      const most = (Dimensions.get('window')[side] * (at.scale - 1)) / 2;
      return Math.min(most, Math.max(-most, v));
    };
    const reset = () => {
      Object.assign(at, { scale: 1, x: 0, y: 0 });
      scale.set(withTiming(1));
      x.set(withTiming(0));
      y.set(withTiming(0));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => Object.assign(from, at, { spread: 0, dx: 0, dy: 0 }),
      onPanResponderMove: (e, g) => {
        const now = spread(e);
        if (now) {
          if (!from.spread) Object.assign(from, at, { spread: now });
          at.scale = Math.min(MAX, Math.max(1, (from.scale * now) / from.spread));
          at.x = within(at.x, 'width');
          at.y = within(at.y, 'height');
          scale.set(at.scale);
          x.set(at.x);
          y.set(at.y);
          Object.assign(from, { dx: g.dx, dy: g.dy, x: at.x, y: at.y });
        } else if (at.scale > 1) {
          if (from.spread) Object.assign(from, at, { spread: 0, dx: g.dx, dy: g.dy });
          at.x = within(from.x + g.dx - from.dx, 'width');
          at.y = within(from.y + g.dy - from.dy, 'height');
          x.set(at.x);
          y.set(at.y);
        }
      },
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) + Math.abs(g.dy) < 8 && !from.spread) {
          const now = Date.now();
          if (now - tapped < DOUBLE_TAP_MS) {
            tapped = 0;
            if (at.scale > 1) reset();
            else {
              at.scale = 2.5;
              scale.set(withTiming(2.5));
            }
          } else tapped = now;
        } else if (at.scale <= 1.02) reset();
      },
    });
  });
  const style = useAnimatedStyle(() => ({
    flex: 1,
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));
  return { handlers: responder.panHandlers, style };
}

function Picture({ uri, label }: { uri: string; label: string }) {
  const { handlers, style } = useZoom();
  return (
    <View {...handlers} style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={style}>
        <Image
          source={{ uri }}
          contentFit="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
          accessibilityIgnoresInvertColors
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}

export function PhotoViewer({
  uri,
  label,
  visible,
  onClose,
}: {
  uri: string;
  label: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useUi();
  const { vars } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* Drawn outside the app's tree on the web: the button needs the theme's colours */}
      <View style={[vars, { flex: 1, backgroundColor: '#0B0C0D' }]}>
        <Picture uri={uri} label={label} />
        <View style={{ position: 'absolute', top: insets.top + 12, right: 16 }}>
          <IconButton icon={X} label={t('common.close')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
