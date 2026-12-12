import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyB_j30f2p7KzluroPw06SC5UnUUnZ5JGXw",
  authDomain: "az-domino.firebaseapp.com",
  projectId: "az-domino",
  storageBucket: "az-domino.firebasestorage.app",
  messagingSenderId: "1034567705705",
  appId: "1:1034567705705:web:2992772c41ba1f89f86ef8"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export function initFirebaseAuth(onUser) {
  signInAnonymously(auth).catch((err) => console.error("Firebase auth xətası:", err));
  return onAuthStateChanged(auth, (user) => {
    if (onUser) onUser(user || null);
  });
}
