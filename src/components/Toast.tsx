import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, radius, shadows, spacing, touch } from "../theme";
import { AppText } from "./AppText";

type ToastState = {
  id: number;
  message: string;
  undo?: () => void;
};

type ToastApi = {
  show: (
    message: string,
    options?: { undo?: () => void; durationMs?: number },
  ) => void;
  hide: () => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);
  const insets = useSafeAreaInsets();

  function hide() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }

  function show(
    message: string,
    options?: { undo?: () => void; durationMs?: number },
  ) {
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = ++idRef.current;
    setToast({ id, message, undo: options?.undo });
    const ms = options?.durationMs ?? (options?.undo ? 6000 : 3500);
    timerRef.current = setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, ms);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <ToastContext value={{ show, hide }}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.wrap,
            { bottom: Math.max(insets.bottom, spacing.base) + spacing.base },
          ]}
        >
          <View style={styles.toast} accessibilityLiveRegion="polite">
            <AppText
              variant="subhead"
              color={colors.onAccent}
              style={styles.message}
            >
              {toast.message}
            </AppText>
            {toast.undo ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Undo"
                onPress={() => {
                  const undo = toast.undo;
                  hide();
                  undo?.();
                }}
                style={({ pressed }) => [
                  styles.undo,
                  pressed && styles.undoPressed,
                ]}
              >
                <AppText variant="subhead" style={styles.undoText}>
                  Undo
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext>
  );
}

export function useToast(): ToastApi {
  const ctx = use(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: spacing.base,
    right: spacing.base,
  },
  toast: {
    backgroundColor: colors.ink,
    borderRadius: radius.card,
    paddingLeft: spacing.base,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    boxShadow: shadows.raised,
  },
  message: {
    flex: 1,
  },
  undo: {
    minWidth: touch.min,
    minHeight: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
  },
  undoPressed: {
    opacity: 0.75,
  },
  undoText: {
    color: colors.marigold,
    fontFamily: fonts.bold,
  },
});
