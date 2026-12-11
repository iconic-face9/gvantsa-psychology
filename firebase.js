import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Public browser SDK configuration, not a service account credential.
const firebaseConfig = {
  apiKey: "AIzaSyCU_4ZoEiqM8rSqOYH2y5AnYRWyNC4iEME",
  authDomain: "gvantsa-psychology.firebaseapp.com",
  projectId: "gvantsa-psychology",
  storageBucket: "gvantsa-psychology.firebasestorage.app",
  messagingSenderId: "4610360188",
  appId: "1:4610360188:web:387b4561b16ab9cb0b1af9"
};
export const app = initializeApp(firebaseConfig);
// Public reCAPTCHA Enterprise site key; no secret or debug token.
const siteKey = "6Lc5FEUuAAAAAArRmdcdHObazZ9SLLTOLD4veTef";
const checks = new WeakMap();
export function ensureAppCheck(target = app) {
  if (!checks.has(target)) {
    checks.set(target, initializeAppCheck(target, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true
    }));
  }
  return checks.get(target);
}
export const appCheck = ensureAppCheck(app);
export async function verifyAppCheck() {
  const result = await getToken(appCheck, false);
  return typeof result.token === "string" && result.token.length > 0;
}
export const auth = getAuth(app);
export const db = getFirestore(app);
