
import { useRouter } from "expo-router";
import { useEffect } from "react";

/**
 * Android opens this route when GitHub sends the user back. signIn() is already
 * reading the same link, so only return to the screen that started it, for
 * example an open invite.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
  return null;
}
