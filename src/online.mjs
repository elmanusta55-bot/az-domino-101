import { db, auth, initFirebaseAuth } from "./firebase.mjs";
import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const ROOMS_COLLECTION = "domino_rooms";

export function observeOnlineUser(callback) {
  return initFirebaseAuth(callback);
}

export function generateRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function createOnlineRoom({ playerName = "Oyunçu 1", mode = "101" }) {
  const user = auth.currentUser;
  if (!user) throw new Error("Firebase istifadəçi girişi hələ hazır deyil.");

  const code = generateRoomCode();
  const roomRef = doc(db, ROOMS_COLLECTION, code);

  await setDoc(roomRef, {
    code,
    mode,
    status: "waiting",
    hostUid: user.uid,
    hostName: playerName,
    guestUid: null,
    guestName: null,
    gameState: null,
    updatedAt: serverTimestamp()
  });

  return { code, role: "host" };
}

export async function joinOnlineRoom({ code, playerName = "Oyunçu 2" }) {
  const user = auth.currentUser;
  if (!user) throw new Error("Firebase istifadəçi girişi hələ hazır deyil.");

  const cleanCode = String(code || "").trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error("6 rəqəmli otaq kodu daxil edin.");
  }

  const roomRef = doc(db, ROOMS_COLLECTION, cleanCode);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) {
    throw new Error("Bu kodla otaq tapılmadı.");
  }

  const data = snap.data();
  if (data.status !== "waiting") {
    throw new Error("Otaq doludur və ya oyun artıq başlayıb.");
  }

  await updateDoc(roomRef, {
    status: "playing",
    guestUid: user.uid,
    guestName: playerName,
    updatedAt: serverTimestamp()
  });

  return { code: cleanCode, role: "guest", roomData: data };
}

export function subscribeToRoom(code, onUpdate) {
  const roomRef = doc(db, ROOMS_COLLECTION, code);
  return onSnapshot(roomRef, (snap) => {
    if (snap.exists()) {
      onUpdate(snap.data());
    }
  });
}

export async function pushOnlineGameState(code, serializedState) {
  const roomRef = doc(db, ROOMS_COLLECTION, code);
  await updateDoc(roomRef, {
    gameState: serializedState,
    updatedAt: serverTimestamp()
  });
}
