import { initializeApp, getApps } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getDatabase } from "firebase/database";

// Copy your Firebase web app values into .env (see .env.example).
const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  databaseURL:
    process.env.REACT_APP_FIREBASE_DATABASE_URL ||
    "https://tryingnewgame-57ac1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID || "tryingnewgame-57ac1",
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
};

const missing = ["apiKey", "authDomain", "appId"].filter(
  (key) => !firebaseConfig[key]
);
if (missing.length) {
  console.warn(
    `[Sayori Connect Four] Missing Firebase config: ${missing.join(", ")}. ` +
      "Fill in the values in your .env file and restart the dev server."
  );
}

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

export async function ensureAnonymousAuth() {
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser;
}
