import { Children, type ReactNode } from "react";
import { Text, type TextProps } from "react-native";
import { typography } from "../theme";

export type TextVariant = keyof typeof typography;

/** Overpass pulls a normal space into the dot of "13 min · 10 km". */
const spaceAfterDot = (child: ReactNode) =>
  typeof child === "string" ? child.replaceAll("· ", "·\u00a0 ") : child;

export function AppText({
  variant = "body",
  color,
  style,
  children,
  ...rest
}: TextProps & {
  variant?: TextVariant;
  color?: string;
}) {
  return (
    <Text
      style={[typography[variant], color ? { color } : undefined, style]}
      {...rest}
    >
      {Children.map(children, spaceAfterDot)}
    </Text>
  );
}
