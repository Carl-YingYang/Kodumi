import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';

export interface NeoSliderProps {
  value: number;
  onChange: (value: number) => void;
  /** Accessible label for screen readers. */
  label: string;
  disabled?: boolean;
}

const TRACK_HEIGHT = 18;
const KNOB = 26;

/**
 * Lightweight neo-brutalist volume slider (no external dependency).
 * Tap anywhere on the track to set the value - the Pressable event provides
 * the x position and the track width lives in state, so no gesture responder
 * refs are involved.
 */
export function NeoSlider({ value, onChange, label, disabled = false }: NeoSliderProps) {
  const clamped = Math.max(0, Math.min(1, value));
  const [trackWidth, setTrackWidth] = useState(0);

  return (
    <Pressable
      onPress={(event) => {
        if (disabled || trackWidth <= 0) return;
        const x = event.nativeEvent.locationX;
        onChange(Math.max(0, Math.min(1, x / trackWidth)));
      }}
      disabled={disabled}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={styles.wrap}
      hitSlop={6}
    >
      <View
        style={styles.track}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      >
        <View style={[styles.fill, { width: `${Math.round(clamped * 100)}%` }]} />
      </View>
      <View style={[styles.knob, { left: `${Math.round(clamped * 100)}%` }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 32,
    justifyContent: 'center',
    position: 'relative',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: RADIUS.pill,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.secondaryBlue,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  knob: {
    position: 'absolute',
    top: (32 - KNOB) / 2,
    marginLeft: -KNOB / 2,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.yellow,
  },
});
