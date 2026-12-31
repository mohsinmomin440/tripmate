import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "../theme";

export function Skeleton({
  width = "100%",
  height = 20,
  borderRadius = radius.card,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.box,
        { width, height, borderRadius },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.line,
    opacity: 0.6,
  },
});
