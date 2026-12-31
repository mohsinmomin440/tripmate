import "expo-sqlite/localStorage/install";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null when no keys are set: the app then works for guests only. */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: localStorage,
          flowType: "pkce",
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

// Refresh the session only while the app is on screen.
AppState.addEventListener("change", (state) => {
  if (state === "active") void supabase?.auth.startAutoRefresh();
  else void supabase?.auth.stopAutoRefresh();
});
