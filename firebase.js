import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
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
export const auth = getAuth(app);
export const db = getFirestore(app);
