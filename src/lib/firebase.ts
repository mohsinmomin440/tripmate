import { getApp, getApps } from "@react-native-firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from "@react-native-firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  type Firestore,
} from "@react-native-firebase/firestore";

/** Only for tests against the emulators on this computer, see docs/09-SETUP.md. */
const emulatorHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;

function connect(): { auth: Auth; db: Firestore } | null {
  if (getApps().length === 0) return null;
  const auth = getAuth();
  // SQLite already keeps everything on the phone, a second copy could disagree.
  const db = initializeFirestore(getApp(), { persistence: false });
  if (emulatorHost) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`);
    connectFirestoreEmulator(db, emulatorHost, 8080);
  }
  return { auth, db };
}

/** Null when built without google-services.json: the app then works for guests only. */
export const firebase = connect();

/** For actions that need an account. */
export function requireAccount() {
  if (!firebase) throw new Error("Accounts are not set up in this build.");
  const user = firebase.auth.currentUser;
  if (!user) throw new Error("sign_in_first");
  return { ...firebase, user };
}
