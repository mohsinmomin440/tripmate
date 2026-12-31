import {
  deleteUser,
  getAdditionalUserInfo,
  OAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
  type AuthProvider,
  type User,
  type UserCredential,
} from "@react-native-firebase/auth";
import { deleteCloudData } from "../../data/firestoreAccount";
import { firebase, requireAccount } from "../../lib/firebase";

// The class works here, only its published type does not fit the functions.
const authProvider = (id: string) =>
  new OAuthProvider(id) as unknown as AuthProvider;

const PROVIDERS = {
  google: { id: "google.com", label: "Google" },
  github: { id: "github.com", label: "GitHub" },
} as const;

export type Provider = keyof typeof PROVIDERS;

export type Account = { id: string; name: string | null };

export function accountOf(user: User, login?: string | null): Account {
  const name =
    user.displayName?.trim() || login || user.email?.split("@")[0] || "";
  return { id: user.uid, name: name.slice(0, 40) || null };
}

/** "Google" or "GitHub" for the signed-in user, for texts. */
export function providerLabel(): string | null {
  const id = firebase?.auth.currentUser?.providerData[0]?.providerId;
  return Object.values(PROVIDERS).find((p) => p.id === id)?.label ?? null;
}

/** Null when the user closed the browser. */
async function unlessClosed(
  work: Promise<UserCredential>,
): Promise<UserCredential | null> {
  try {
    return await work;
  } catch (error) {
    const code = String((error as { code?: unknown } | null)?.code);
    if (/cancell?ed/.test(code)) return null;
    if (code.endsWith("network-request-failed")) {
      throw new Error("No internet connection. Try again when you are online.");
    }
    if (code.endsWith("account-exists-with-different-credential")) {
      throw new Error(
        "This email already has an account. Sign in the way you did the first time.",
      );
    }
    throw error;
  }
}

/** Opens the provider in the browser. The client secrets stay with Firebase. */
export async function signInWith(provider: Provider): Promise<Account | null> {
  if (!firebase) throw new Error("Accounts are not set up in this build.");
  const result = await unlessClosed(
    signInWithPopup(firebase.auth, authProvider(PROVIDERS[provider].id)),
  );
  return (
    result && accountOf(result.user, getAdditionalUserInfo(result)?.username)
  );
}

/**
 * The provider asks again first: Firebase deletes an account only shortly after a
 * sign-in, and this way nothing is deleted before we know it will work.
 */
export async function deleteAccountEverywhere(): Promise<boolean> {
  const { db, user } = requireAccount();
  const confirmed = await unlessClosed(
    reauthenticateWithPopup(
      user,
      authProvider(user.providerData[0]?.providerId ?? PROVIDERS.github.id),
    ),
  );
  if (!confirmed) return false;
  await deleteCloudData(db, user.uid);
  await deleteUser(user);
  return true;
}
