import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useThemeColors } from "@/state/ThemeProvider";

export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  /** Accessible label for screen readers. */
  label: string;
  disabled?: boolean;
}

const TRACK_HEIGHT = 8;
const KNOB = 22;
const WRAP_HEIGHT = 36;

/**
 * Lightweight volume slider (no external dependency). Tap anywhere on the
 * track to set the value - the Pressable event provides the x position and
 * the track width lives in state, so no gesture responder refs are involved.
 */
export function Slider({
  value,
  onChange,
  label,
  disabled = false,
}: SliderProps) {
  const C = useThemeColors();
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
        style={[styles.track, { backgroundColor: C.surfaceAlt }]}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      >
        <View
          style={[
            styles.fill,
            {
              backgroundColor: disabled ? C.textFaint : C.primary,
              width: `${Math.round(clamped * 100)}%`,
            },
          ]}
        />
      </View>
      <View
        style={[
          styles.knob,
          {
            backgroundColor: disabled ? C.textFaint : C.primary,
            left: `${Math.round(clamped * 100)}%`,
          },
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: WRAP_HEIGHT,
    justifyContent: "center",
    position: "relative",
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
  },
  knob: {
    position: "absolute",
    top: (WRAP_HEIGHT - KNOB) / 2,
    marginLeft: -KNOB / 2,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
  },
});
