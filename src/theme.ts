import type { TextStyle } from "react-native";

// Indian highway signs: green boards, white lettering, yellow milestones.
export const colors = {
  ink: "#16211c",
  muted: "#55635b",
  page: "#eff3ed",
  surface: "#ffffff",
  line: "#d3dcd4",
  board: "#0d5c3b",
  boardDeep: "#0a4a30",
  boardSoft: "#dcebe0",
  boardFaint: "#bcd3c4", // secondary text and quiet shapes on a board
  marigold: "#ffb31f",
  marigoldSoft: "#fff0cc",
  danger: "#b3261e",
  dangerSoft: "#fce8e4",
  good: "#1a7a45",
  goodSoft: "#e3f3e8",
  onAccent: "#ffffff",
  onAccentPressed: "rgba(255, 255, 255, 0.16)",
  overlay: "rgba(10, 28, 20, 0.5)",
  shadow: "rgba(16, 44, 30, 0.12)",
} as const;

export const gradients = {
  action: "linear-gradient(100deg, #ffd257 0%, #ffb31f 52%, #ff9626 100%)",
  actionPressed:
    "linear-gradient(100deg, #f5c23c 0%, #f2a00f 52%, #ec8414 100%)",
  danger: "linear-gradient(100deg, #cd3b2e 0%, #a31d16 100%)",
  dangerPressed: "linear-gradient(100deg, #b02f23 0%, #871510 100%)",
  board: "linear-gradient(180deg, #117049 0%, #0a4a30 100%)",
} as const;

/** Background and text for the initials of a person. */
export const avatarTones = [
  ["#dcebe0", "#0d5c3b"],
  ["#ffe9b8", "#714300"],
  ["#fbdcd2", "#8a2c17"],
  ["#d6e7f1", "#1b4d6b"],
  ["#e6e8c4", "#4b5210"],
] as const;

export const fonts = {
  regular: "Overpass_400Regular",
  semiBold: "Overpass_600SemiBold",
  bold: "Overpass_700Bold",
  heavy: "Overpass_800ExtraBold",
} as const;

export const sizes = {
  xs: 13,
  sm: 15,
  md: 17,
  lg: 22,
  xl: 32,
} as const;

export const typography = {
  caption: {
    fontFamily: fonts.regular,
    fontSize: sizes.xs,
    lineHeight: 18,
    color: colors.muted,
  },
  subhead: {
    fontFamily: fonts.regular,
    fontSize: sizes.sm,
    lineHeight: 21,
    color: colors.muted,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: sizes.md,
    lineHeight: 24,
    color: colors.ink,
  },
  headline: {
    fontFamily: fonts.semiBold,
    fontSize: sizes.md,
    lineHeight: 24,
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: sizes.lg,
    lineHeight: 28,
    color: colors.ink,
  },
  display: {
    fontFamily: fonts.heavy,
    fontSize: sizes.xl,
    lineHeight: 40,
    color: colors.ink,
  },
} as const satisfies Record<string, TextStyle>;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  card: 14,
  sheet: 20,
  pill: 999,
} as const;

export const motion = {
  press: 150,
  tab: 160,
  fast: 180,
  sheet: 240,
} as const;

export const touch = {
  min: 48,
  button: 54,
} as const;

export const shadows = {
  card: `0 1px 4px ${colors.shadow}`,
  action: "0 4px 12px rgba(201, 116, 12, 0.3)",
  floating: "0 5px 12px rgba(10, 40, 26, 0.14)",
  raised: `0 4px 14px ${colors.shadow}`,
} as const;
