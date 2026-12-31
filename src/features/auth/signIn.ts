import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../../lib/supabase";

/** True when signed in, false when the user closed the browser. */
export async function signInWithGitHub(): Promise<boolean> {
  if (!supabase) throw new Error("Accounts are not set up in this build.");
  const redirectTo = Linking.createURL("auth/callback"); // tripmate://auth/callback
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return false;
  const code = new URL(result.url).searchParams.get("code");
  if (!code) throw new Error("GitHub sign-in did not complete.");
  const exchange = await supabase.auth.exchangeCodeForSession(code);
  if (exchange.error) throw exchange.error;
  return true;
}
