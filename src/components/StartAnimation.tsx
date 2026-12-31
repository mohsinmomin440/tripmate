import { Image } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { colors, fonts } from "../theme";
import { AppText } from "./AppText";

// The system splash shows the empty pin at this size. Keep it equal to
// `imageWidth` in app.json, so the animation takes over without a jump.
const LOGO = 150;
const UNIT = LOGO / 512; // the logo is drawn on a 512 grid
const WINDOW = 236 * UNIT;
const PARTS = 4;

const out = Easing.out(Easing.cubic);

/** Fills the pin with a sunrise and a road, then opens the app under it. */
export function StartAnimation({
  ready,
  onDone,
}: {
  ready: boolean;
  onDone: () => void;
}) {
  const reduced = useReducedMotion();
  const [loaded, setLoaded] = useState(0);
  const started = useRef(false);
  const scene = useSharedValue(0); // hills and sun come up
  const road = useSharedValue(0); // the road runs to the horizon
  const jump = useSharedValue(0);
  const ring = useSharedValue(0);
  const name = useSharedValue(0);
  const leave = useSharedValue(0);

  const canStart = ready && loaded >= PARTS;

  useEffect(() => {
    if (!canStart || started.current) return;
    started.current = true;
    void SplashScreen.hideAsync();

    if (reduced) {
      scene.set(1);
      road.set(1);
      name.set(1);
    } else {
      scene.set(withTiming(1, { duration: 650, easing: out }));
      road.set(withDelay(350, withTiming(1, { duration: 450, easing: out })));
      jump.set(
        withDelay(
          750,
          withSequence(
            withTiming(1, { duration: 190, easing: out }),
            withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }),
          ),
        ),
      );
      ring.set(withDelay(1100, withTiming(1, { duration: 500, easing: out })));
      name.set(withDelay(900, withTiming(1, { duration: 350, easing: out })));
    }
    leave.set(
      withDelay(
        reduced ? 500 : 1600,
        withTiming(1, { duration: 260 }, (finished) => {
          if (finished) scheduleOnRN(onDone);
        }),
      ),
    );
  }, [canStart, reduced, onDone, scene, road, jump, ring, name, leave]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - leave.get() }));
  const pinStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -28 * jump.get() },
      { scale: 1 + (reduced ? 0 : 0.12 * leave.get()) },
    ],
  }));
  const sunStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: WINDOW * 0.6 * (1 - scene.get()) }],
  }));
  const hillsStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: WINDOW * 0.45 * (1 - scene.get()) }],
  }));
  const roadStyle = useAnimatedStyle(() => ({ height: WINDOW * road.get() }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.get() === 0 ? 0 : 0.7 * (1 - ring.get()),
    transform: [{ scaleX: 0.3 + ring.get() }, { scaleY: 0.3 + ring.get() }],
  }));
  const nameStyle = useAnimatedStyle(() => ({
    opacity: name.get(),
    transform: [{ translateY: 14 * (1 - name.get()) }],
  }));

  const onLoadEnd = () => setLoaded((count) => count + 1);

  return (
    <Animated.View
      style={[styles.root, rootStyle]}
      accessible
      accessibilityLabel="TripMate is opening"
    >
      <View style={styles.logo}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View style={[styles.logo, pinStyle]}>
          <Image
            source={require("../../assets/images/splash-icon.png")}
            style={styles.logo}
            onLoadEnd={onLoadEnd}
          />
          <View style={styles.window}>
            <Animated.View style={[styles.sun, sunStyle]}>
              <Image
                source={require("../../assets/logo/sun.png")}
                style={styles.fill}
                onLoadEnd={onLoadEnd}
              />
            </Animated.View>
            <Animated.View style={[styles.scene, hillsStyle]}>
              <Image
                source={require("../../assets/logo/hills.png")}
                style={styles.fill}
                onLoadEnd={onLoadEnd}
              />
            </Animated.View>
            <Animated.View style={[styles.roadClip, roadStyle]}>
              <Image
                source={require("../../assets/logo/road.png")}
                style={styles.scene}
                onLoadEnd={onLoadEnd}
              />
            </Animated.View>
          </View>
        </Animated.View>
        <Animated.View style={[styles.name, nameStyle]}>
          <AppText style={styles.nameText}>TripMate</AppText>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.boardDeep,
  },
  logo: {
    width: LOGO,
    height: LOGO,
  },
  window: {
    position: "absolute",
    left: 138 * UNIT,
    top: 88 * UNIT,
    width: WINDOW,
    height: WINDOW,
    borderRadius: WINDOW / 2,
    overflow: "hidden",
  },
  sun: {
    position: "absolute",
    left: (210 - 138) * UNIT,
    top: (134 - 88) * UNIT,
    width: 92 * UNIT,
    height: 92 * UNIT,
  },
  scene: {
    position: "absolute",
    left: 0,
    bottom: 0,
    width: WINDOW,
    height: WINDOW,
  },
  roadClip: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  fill: {
    width: "100%",
    height: "100%",
  },
  // A flat circle under the tip, where the pin lands.
  ring: {
    position: "absolute",
    left: LOGO / 2 - 45,
    top: 484 * UNIT - 12,
    width: 90,
    height: 24,
    borderRadius: 45,
    borderWidth: 3,
    borderColor: colors.marigold,
  },
  name: {
    position: "absolute",
    top: LOGO + 18,
    left: -100,
    right: -100,
    alignItems: "center",
  },
  nameText: {
    fontFamily: fonts.heavy,
    fontSize: 38,
    lineHeight: 48,
    color: colors.onAccent,
  },
});
