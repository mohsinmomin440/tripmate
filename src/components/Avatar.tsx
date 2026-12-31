import { StyleSheet, View } from "react-native";
import { avatarTones, colors, fonts, radius, sizes } from "../theme";
import { AppText } from "./AppText";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function toneOf(name: string) {
  let sum = 0;
  for (const letter of name) sum += letter.codePointAt(0) ?? 0;
  return avatarTones[sum % avatarTones.length];
}

export function Avatar({
  name,
  size = 40,
  accent = false,
}: {
  name: string;
  size?: number;
  accent?: boolean;
}) {
  const [background, text] = accent
    ? [colors.board, colors.onAccent]
    : toneOf(name);

  return (
    <View
      accessibilityElementsHidden
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          backgroundColor: background,
        },
      ]}
    >
      <AppText
        variant="subhead"
        style={[
          styles.text,
          {
            fontSize: size >= 44 ? sizes.md : sizes.xs,
            color: text,
          },
        ]}
      >
        {initialsOf(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontFamily: fonts.bold,
  },
});
