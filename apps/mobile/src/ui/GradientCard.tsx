import { brandGradient } from '@sambhal/tokens';
import { type ReactNode, useId } from 'react';
import { View, type ViewProps } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** Brand gradient card (Home hero): green #23854A -> #0F6B3A at 135°, solid white text on it */
export function GradientCard({
  children,
  className,
  flush,
  ...rest
}: ViewProps & {
  children: ReactNode;
  className?: string;
  /** No padding, for content that brings its own */ flush?: boolean;
}) {
  // Its own name: on the web, two cards with the same one share the first, which may be hidden
  const id = `brand${useId().replace(/\W/g, '')}`;
  return (
    <View
      {...rest}
      className={`overflow-hidden rounded-lg ${flush ? '' : 'p-5'} ${className ?? ''}`}
    >
      <Svg
        style={{ position: 'absolute', inset: 0 }}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={brandGradient.start} />
            <Stop offset="1" stopColor={brandGradient.end} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}
