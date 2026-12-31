import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedRef } from "react-native-reanimated";
import Sortable from "react-native-sortables";
import { moveStop } from "../../core/plan";
import type { Rows } from "../../core/rows";
import type { Store } from "../../data/store";
import { motion, spacing } from "../../theme";

type Stop = Rows["stops"];

export function DayList({
  store,
  day,
  stops,
  renderStop,
  footer,
}: {
  store: Store;
  day: number | null;
  stops: Stop[]; // in order
  renderStop: (stop: Stop, index: number) => ReactNode;
  footer?: ReactNode;
}) {
  const scroll = useAnimatedRef<Animated.ScrollView>();

  function drop(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return;
    const stop = stops[fromIndex];
    if (!stop) return;
    const others = stops.filter((other) => other.id !== stop.id);
    store.batch(() => {
      for (const { id, ...change } of moveStop(others, stop.id, day, toIndex)) {
        const entry = store.get("stops", id);
        if (entry) store.save("stops", { ...entry.data, ...change });
      }
    });
  }

  return (
    <Animated.ScrollView
      ref={scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator
    >
      <Sortable.Grid
        key={`day-grid-${day ?? "ideas"}`}
        columns={1}
        rowGap={0}
        data={stops}
        keyExtractor={(stop) => stop.id}
        renderItem={({ item, index }) => (
          <View>{renderStop(item, index)}</View>
        )}
        customHandle
        scrollableRef={scroll}
        autoScrollEnabled
        autoScrollActivationOffset={[80, 80]}
        autoScrollMaxVelocity={650}
        overDrag="vertical"
        activeItemScale={1.02}
        activeItemShadowOpacity={0.22}
        inactiveItemOpacity={0.85}
        activationAnimationDuration={motion.fast}
        dropAnimationDuration={motion.fast}
        onDragEnd={({ fromIndex, toIndex }) => drop(fromIndex, toIndex)}
      />
      {footer}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
});
