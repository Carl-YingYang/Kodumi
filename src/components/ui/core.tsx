import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
    type StyleProp,
    type TextInputProps,
    type ViewStyle,
} from "react-native";
import Animated, {
    Easing,
    FadeIn,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
    FONT,
    MOTION,
    PRIMARY_BUTTON_HEIGHT,
    RADIUS,
    SPACING,
    TOUCH_TARGET,
    cardShadow,
    categoryTint,
    makeText,
    type AccentHue,
    type Palette,
} from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";

// ---------------------------------------------------------------------------
// Screen - safe-area padded page container
// ---------------------------------------------------------------------------
export function Screen({
    children,
    scroll = true,
    style,
    contentStyle,
}: {
    children: React.ReactNode;
    scroll?: boolean;
    style?: StyleProp<ViewStyle>;
    contentStyle?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const insets = useSafeAreaInsets();
    const base: ViewStyle = {
        flex: 1,
        backgroundColor: C.bg,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingHorizontal: SPACING.lg,
    };
    if (!scroll) {
        return <View style={[base, style]}>{children}</View>;
    }
    return (
        <ScrollView
            style={[base, style]}
            contentContainerStyle={[styles.screenContent, contentStyle]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
        >
            {children}
        </ScrollView>
    );
}

// ---------------------------------------------------------------------------
// Header - one-line title (max 3 words), optional back + right slot
// ---------------------------------------------------------------------------
export function Header({
    title,
    onBack,
    right,
    subtitle,
    style,
}: {
    title: string;
    onBack?: () => void;
    right?: React.ReactNode;
    subtitle?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const text = useMemo(() => makeText(C), [C]);
    return (
        <View style={[styles.headerRow, style]}>
            {onBack ? <IconButton icon="chevron-back" label="Back" onPress={onBack} /> : null}
            <View style={styles.headerText}>
                <Text style={text.title} numberOfLines={1} accessibilityRole="header">
                    {title}
                </Text>
                {subtitle ? (
                    <Text style={text.caption} numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {right ? <View style={styles.headerRight}>{right}</View> : null}
        </View>
    );
}

// ---------------------------------------------------------------------------
// IconButton - 44px round icon button (ghost)
// ---------------------------------------------------------------------------
export function IconButton({
    icon,
    label,
    onPress,
    color,
    style,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
    color?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={8}
            style={({ pressed }) => [
                styles.iconButton,
                { backgroundColor: pressed ? C.surfaceAlt : C.surface },
                style,
            ]}
        >
            <Ionicons name={icon} size={20} color={color ?? C.text} />
        </Pressable>
    );
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
export interface CardProps {
    children: React.ReactNode;
    bg?: string;
    style?: StyleProp<ViewStyle>;
    padding?: number;
}

export function Card({ children, bg, style, padding = SPACING.lg }: CardProps) {
    const C = useThemeColors();
    return (
        <View
            style={[
                styles.card,
                { backgroundColor: bg ?? C.surface, padding },
                cardShadow(C),
                style,
            ]}
        >
            {children}
        </View>
    );
}

// ---------------------------------------------------------------------------
// Badge - state only (never decorative)
// ---------------------------------------------------------------------------
export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";

export function Badge({
    label,
    tone = "neutral",
    icon,
    style,
}: {
    label: string;
    tone?: BadgeTone;
    icon?: keyof typeof Ionicons.glyphMap;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const tones: Record<BadgeTone, { bg: string; fg: string }> = {
        neutral: { bg: C.surfaceAlt, fg: C.textMuted },
        primary: { bg: C.primarySoft, fg: C.primary },
        success: { bg: C.successSoft, fg: C.success },
        warning: { bg: C.warningSoft, fg: C.warning },
        danger: { bg: C.dangerSoft, fg: C.danger },
    };
    const t = tones[tone];
    return (
        <View style={[styles.badge, { backgroundColor: t.bg }, style]}>
            {icon ? <Ionicons name={icon} size={12} color={t.fg} /> : null}
            <Text style={[styles.badgeText, { color: t.fg }]}>{label}</Text>
        </View>
    );
}

// ---------------------------------------------------------------------------
// IconTile - small rounded icon on a fixed muted hue (category/course icons)
// ---------------------------------------------------------------------------
export function IconTile({
    icon,
    accent,
    size = 36,
    style,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    accent?: string;
    size?: number;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const tint = categoryTint(C, accent as AccentHue);
    return (
        <View
            style={[
                { width: size, height: size, borderRadius: size * 0.28, backgroundColor: tint.bg, alignItems: "center", justifyContent: "center" },
                style,
            ]}
        >
            <Ionicons name={icon} size={Math.round(size * 0.5)} color={tint.fg} />
        </View>
    );
}

// ---------------------------------------------------------------------------
// SectionHeader - title + optional action link
// ---------------------------------------------------------------------------
export function SectionHeader({
    title,
    actionLabel,
    onAction,
    style,
}: {
    title: string;
    actionLabel?: string;
    onAction?: () => void;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const text = useMemo(() => makeText(C), [C]);
    return (
        <View style={[styles.sectionRow, style]}>
            <Text style={text.heading} accessibilityRole="header">
                {title}
            </Text>
            {actionLabel && onAction ? (
                <Pressable
                    onPress={onAction}
                    accessibilityRole="button"
                    accessibilityLabel={actionLabel}
                    hitSlop={8}
                >
                    <Text style={[styles.sectionAction, { color: C.primary }]}>{actionLabel}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

// ---------------------------------------------------------------------------
// Button - primary / secondary / ghost / danger with loading state
// ---------------------------------------------------------------------------
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps {
    label: string;
    onPress: () => void;
    variant?: ButtonVariant;
    icon?: keyof typeof Ionicons.glyphMap;
    disabled?: boolean;
    loading?: boolean;
    fullWidth?: boolean;
    size?: "sm" | "md" | "lg";
    style?: StyleProp<ViewStyle>;
}

export function Button({
    label,
    onPress,
    variant = "primary",
    icon,
    disabled = false,
    loading = false,
    fullWidth = false,
    size = "md",
    style,
}: ButtonProps) {
    const C = useThemeColors();
    const inert = disabled || loading;
    const height = size === "lg" ? PRIMARY_BUTTON_HEIGHT : size === "sm" ? 36 : TOUCH_TARGET;
    const font = size === "lg" ? 16 : size === "sm" ? 13 : 15;

    const paletteFor = (c: Palette): { bg: string; fg: string; pressedBg?: string } => {
        switch (variant) {
            case "primary":
                return { bg: c.primary, fg: c.onPrimary, pressedBg: c.primaryPressed };
            case "secondary":
                return { bg: c.primarySoft, fg: c.primary, pressedBg: c.surfaceAlt };
            case "danger":
                return { bg: c.dangerSoft, fg: c.danger, pressedBg: c.surfaceAlt };
            case "ghost":
            default:
                return { bg: "transparent", fg: c.primary };
        }
    };
    const v = paletteFor(C);

    return (
        <Pressable
            onPress={onPress}
            disabled={inert}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: inert, busy: loading }}
            style={({ pressed }) => [
                styles.button,
                {
                    backgroundColor: inert ? C.disabledBg : pressed ? (v.pressedBg ?? v.bg) : v.bg,
                    minHeight: height,
                    paddingVertical: size === "sm" ? 6 : 12,
                    paddingHorizontal: size === "sm" ? 14 : 20,
                },
                variant === "secondary" && !inert && { borderWidth: 1, borderColor: C.border },
                variant === "danger" && !inert && { borderWidth: 1, borderColor: C.dangerSoft },
                fullWidth && { alignSelf: "stretch" },
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator size="small" color={inert ? C.textFaint : v.fg} />
            ) : icon ? (
                <Ionicons name={icon} size={font + 2} color={inert ? C.textFaint : v.fg} />
            ) : null}
            <Text
                style={[
                    styles.buttonLabel,
                    { fontSize: font, color: inert ? C.textFaint : v.fg },
                ]}
                numberOfLines={1}
            >
                {label}
            </Text>
        </Pressable>
    );
}

// ---------------------------------------------------------------------------
// ListRow - pressable settings/list row with optional value + chevron
// ---------------------------------------------------------------------------
export function ListRow({
    icon,
    label,
    sublabel,
    value,
    onPress,
    danger,
    right,
    first,
    last,
    style,
}: {
    icon?: keyof typeof Ionicons.glyphMap;
    label: string;
    sublabel?: string;
    value?: string;
    onPress?: () => void;
    danger?: boolean;
    right?: React.ReactNode;
    first?: boolean;
    last?: boolean;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const text = useMemo(() => makeText(C), [C]);
    const Row = onPress ? Pressable : View;
    return (
        <Row
            {...(onPress
                ? {
                      onPress,
                      accessibilityRole: "button" as const,
                      accessibilityLabel: label,
                      style: ({ pressed }: { pressed: boolean }) => [
                          styles.listRow,
                          pressed && { backgroundColor: C.surfaceAlt },
                          style,
                      ],
                  }
                : { style: [styles.listRow, style] })}
        >
            {icon ? (
                <Ionicons
                    name={icon}
                    size={20}
                    color={danger ? C.danger : C.textMuted}
                    style={styles.listRowIcon}
                />
            ) : null}
            <View style={styles.listRowText}>
                <Text style={[text.bodyBold, { color: danger ? C.danger : C.text }]} numberOfLines={1}>
                    {label}
                </Text>
                {sublabel ? (
                    <Text style={text.caption} numberOfLines={2}>
                        {sublabel}
                    </Text>
                ) : null}
            </View>
            {value ? (
                <Text style={[text.caption, styles.listRowValue]} numberOfLines={1}>
                    {value}
                </Text>
            ) : null}
            {right}
            {onPress && !right ? (
                <Ionicons name="chevron-forward" size={16} color={C.textFaint} />
            ) : null}
            {!last ? <View style={[styles.listRowDivider, { backgroundColor: C.border }]} /> : null}
        </Row>
    );
}

// ---------------------------------------------------------------------------
// SegmentedControl
// ---------------------------------------------------------------------------
export function SegmentedControl({
    options,
    value,
    onChange,
    style,
}: {
    options: { value: string; label: string }[];
    value: string;
    onChange: (value: string) => void;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    return (
        <View
            style={[styles.segmented, { backgroundColor: C.surfaceAlt }, style]}
            accessibilityRole="tablist"
        >
            {options.map((opt) => {
                const active = opt.value === value;
                return (
                    <Pressable
                        key={opt.value}
                        onPress={() => onChange(opt.value)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        style={[
                            styles.segment,
                            active && { backgroundColor: C.surface, ...cardShadow(C) },
                        ]}
                    >
                        <Text
                            style={[
                                styles.segmentLabel,
                                { color: active ? C.text : C.textMuted },
                            ]}
                            numberOfLines={1}
                        >
                            {opt.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

// ---------------------------------------------------------------------------
// ProgressBar
// ---------------------------------------------------------------------------
export function ProgressBar({
    value,
    max,
    color,
    height = 8,
    style,
}: {
    value: number;
    max: number;
    color?: string;
    height?: number;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const ratio = useSharedValue(0);
    React.useEffect(() => {
        const target = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
        ratio.value = withTiming(target, {
            duration: MOTION.slow,
            easing: Easing.out(Easing.quad),
        });
    }, [value, max, ratio]);

    const fill = useAnimatedStyle(() => ({
        width: `${Math.round(ratio.value * 100)}%`,
    }));

    return (
        <View
            style={[styles.track, { backgroundColor: C.surfaceAlt, height }, style]}
            accessibilityRole="progressbar"
        >
            <Animated.View
                style={[styles.fill, { backgroundColor: color ?? C.primary }, fill]}
            />
        </View>
    );
}

// ---------------------------------------------------------------------------
// Skeleton - content-shaped loading placeholder
// ---------------------------------------------------------------------------
export function Skeleton({ width, height, style, round }: { width?: number | `${number}%`; height: number; style?: StyleProp<ViewStyle>; round?: boolean }) {
    const C = useThemeColors();
    const opacity = useSharedValue(0.5);
    React.useEffect(() => {
        opacity.value = withRepeat(
            withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
            -1,
            true,
        );
    }, [opacity]);
    const anim = useAnimatedStyle(() => ({ opacity: opacity.value }));
    return (
        <Animated.View
            style={[
                { width: width ?? "100%", height, borderRadius: round ? height / 2 : RADIUS.sm, backgroundColor: C.surfaceAlt },
                anim,
                style,
            ]}
        />
    );
}

// ---------------------------------------------------------------------------
// EmptyState - icon + one line + one button
// ---------------------------------------------------------------------------
export function EmptyState({
    icon,
    title,
    description,
    actionLabel,
    onAction,
    style,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    description?: string;
    actionLabel?: string;
    onAction?: () => void;
    style?: StyleProp<ViewStyle>;
}) {
    const C = useThemeColors();
    const text = useMemo(() => makeText(C), [C]);
    return (
        <View style={[styles.empty, style]}>
            <View style={[styles.emptyIcon, { backgroundColor: C.primarySoft }]}>
                <Ionicons name={icon} size={24} color={C.primary} />
            </View>
            <Text style={[text.subheading, { textAlign: "center" }]}>{title}</Text>
            {description ? (
                <Text style={[text.caption, { textAlign: "center" }]}>{description}</Text>
            ) : null}
            {actionLabel && onAction ? (
                <Button label={actionLabel} onPress={onAction} size="sm" style={styles.emptyAction} />
            ) : null}
        </View>
    );
}

// ---------------------------------------------------------------------------
// FormField - visible label + input + inline error
// ---------------------------------------------------------------------------
export function FormField({
    label,
    error,
    hint,
    style,
    ...input
}: TextInputProps & { label: string; error?: string | null; hint?: string }) {
    const C = useThemeColors();
    return (
        <View style={[styles.field, style]}>
            <Text style={[styles.fieldLabel, { color: C.textMuted }]}>{label}</Text>
            <TextInput
                {...input}
                placeholderTextColor={C.textFaint}
                style={[
                    styles.fieldInput,
                    {
                        backgroundColor: C.surface,
                        borderColor: error ? C.danger : C.border,
                        color: C.text,
                    },
                    input.multiline && { minHeight: 88, textAlignVertical: "top", paddingTop: SPACING.md },
                ]}
            />
            {error ? (
                <Text style={[styles.fieldHint, { color: C.danger }]} accessibilityLiveRegion="polite">
                    {error}
                </Text>
            ) : hint ? (
                <Text style={[styles.fieldHint, { color: C.textFaint }]}>{hint}</Text>
            ) : null}
        </View>
    );
}


// ---------------------------------------------------------------------------
// SectionTitle - title + optional subtitle + right slot
// ---------------------------------------------------------------------------
export interface SectionTitleProps {
    title: string;
    subtitle?: string;
    right?: React.ReactNode;
    style?: StyleProp<ViewStyle>;
}

export function SectionTitle({ title, subtitle, right, style }: SectionTitleProps) {
    const C = useThemeColors();
    const text = useMemo(() => makeText(C), [C]);
    return (
        <View style={[styles.sectionRow, style]}>
            <View style={{ flex: 1, gap: 2 }}>
                <Text style={text.heading}>{title}</Text>
                {subtitle ? <Text style={text.caption}>{subtitle}</Text> : null}
            </View>
            {right}
        </View>
    );
}

// ---------------------------------------------------------------------------
// StatTile - compact metric tile
// ---------------------------------------------------------------------------
export interface StatTileProps {
    label: string;
    value: string;
    icon: keyof typeof Ionicons.glyphMap;
    bg?: string;
    iconColor?: string;
    style?: StyleProp<ViewStyle>;
}

export function StatTile({ label, value, icon, bg, iconColor, style }: StatTileProps) {
    const C = useThemeColors();
    return (
        <Card bg={bg ?? C.primarySoft} style={[styles.statTile, style]} padding={SPACING.md}>
            <Ionicons name={icon} size={18} color={iconColor ?? C.textMuted} />
            <Text style={[styles.statValue, { color: C.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {value}
            </Text>
            <Text style={[styles.statLabel, { color: C.textMuted }]}>{label}</Text>
        </Card>
    );
}

// ---------------------------------------------------------------------------
// LoadingView - quiet centered loading state
// ---------------------------------------------------------------------------
export function LoadingView({ label = "Loading..." }: { label?: string }) {
    const C = useThemeColors();
    return (
        <View style={styles.center}>
            <Skeleton width={28} height={28} round />
            <Text style={[makeText(C).caption, { marginTop: SPACING.sm }]}>{label}</Text>
        </View>
    );
}

// ---------------------------------------------------------------------------
// Friendly error helper - maps any thrown error to plain language
// ---------------------------------------------------------------------------
const FRIENDLY_ERROR = "Couldn't load this. Check your connection and try again.";

export function friendlyError(err: unknown): string {
    // Never surface raw messages, ids or stack text in the UI.
    if (err && typeof err === "object") {
        const code = (err as { code?: string }).code;
        const message = (err as { message?: string }).message;
        if (code === "bad_jwt" || code === "session_expired") {
            return "You're signed out. Sign in again to continue.";
        }
        if (typeof message === "string" && /network|fetch|connect/i.test(message)) {
            return "No connection right now. Check your internet and try again.";
        }
    }
    return FRIENDLY_ERROR;
}

// ---------------------------------------------------------------------------
// styles
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
    screenContent: {
        paddingBottom: SPACING.xxl,
        gap: SPACING.lg,
    },
    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.md,
        marginTop: SPACING.sm,
    },
    headerText: {
        flex: 1,
        gap: 2,
    },
    headerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.sm,
    },
    iconButton: {
        width: 40,
        height: 40,
        borderRadius: RADIUS.md,
        alignItems: "center",
        justifyContent: "center",
    },
    card: {
        borderRadius: RADIUS.lg,
        borderWidth: 0.5,
    },
    badge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: RADIUS.pill,
        alignSelf: "flex-start",
    },
    badgeText: {
        fontFamily: FONT.semibold,
        fontSize: 12,
        lineHeight: 16,
    },
    sectionRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.md,
    },
    sectionAction: {
        fontFamily: FONT.semibold,
        fontSize: 14,
    },
    button: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: SPACING.sm,
        borderRadius: RADIUS.md,
    },
    buttonLabel: {
        fontFamily: FONT.semibold,
        letterSpacing: 0.1,
    },
    listRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.md,
        minHeight: TOUCH_TARGET,
        paddingVertical: SPACING.md,
    },
    listRowIcon: {
        width: 24,
    },
    listRowText: {
        flex: 1,
        gap: 2,
    },
    listRowValue: {
        maxWidth: 140,
        textAlign: "right",
    },
    listRowDivider: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 0.5,
    },
    segmented: {
        flexDirection: "row",
        borderRadius: RADIUS.md,
        padding: 3,
        gap: 2,
    },
    segment: {
        flex: 1,
        borderRadius: RADIUS.sm,
        paddingVertical: 9,
        alignItems: "center",
        minHeight: TOUCH_TARGET - 8,
        justifyContent: "center",
    },
    segmentLabel: {
        fontFamily: FONT.semibold,
        fontSize: 14,
    },
    track: {
        borderRadius: RADIUS.pill,
        overflow: "hidden",
    },
    fill: {
        height: "100%",
        borderRadius: RADIUS.pill,
    },
    empty: {
        alignItems: "center",
        gap: SPACING.sm,
        paddingVertical: SPACING.xl,
    },
    emptyIcon: {
        width: 48,
        height: 48,
        borderRadius: RADIUS.lg,
        alignItems: "center",
        justifyContent: "center",
    },
    emptyAction: {
        marginTop: SPACING.xs,
    },
    statTile: {
        flex: 1,
        gap: 6,
    },
    statValue: {
        fontFamily: FONT.bold,
        fontSize: 20,
    },
    statLabel: {
        fontFamily: FONT.semibold,
        fontSize: 12,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: SPACING.xxl,
    },
    field: {
        gap: 6,
    },
    fieldLabel: {
        fontFamily: FONT.semibold,
        fontSize: 14,
    },
    fieldInput: {
        borderRadius: RADIUS.md,
        borderWidth: 1,
        paddingHorizontal: SPACING.lg,
        minHeight: TOUCH_TARGET,
        fontSize: 15,
        fontFamily: FONT.regular,
    },
    fieldHint: {
        fontFamily: FONT.regular,
        fontSize: 13,
        lineHeight: 18,
    },
});

export { FadeIn, categoryTint, makeText };
