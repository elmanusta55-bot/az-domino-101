import { db, auth, initFirebaseAuth } from "./firebase.mjs";
import {
  observeOnlineUser,
  createOnlineRoom,
  joinOnlineRoom,
  subscribeToRoom,
  pushOnlineGameState
} from "./online.mjs";
import {
  createDeck,
  shuffleDeck,
  dealHands,
  canPlayTile,
  playTileOnBoard,
  calculateHandPoints
} from "./domino.mjs";
import { calculatePhone365Points } from "./phone365.mjs";

// --- Qlobal Oyun Vəziyyəti ---
let isOnlineMatch = false;
let activeOnlineCode = null;
let activeOnlineRole = null; // "host" (Oyunçu 1) və ya "guest" (Oyunçu 2)
let unsubscribeRoom = null;
let isApplyingRemoteState = false;

let gameState = {
  mode: "101", // "101" və ya "365"
  status: "idle", // "idle", "playing", "round_end", "game_over"
  turn: "host", // "host" və ya "guest"
  board: [],
  leftEnd: null,
  rightEnd: null,
  boneyard: [],
  hostHand: [],
  guestHand: [],
  hostScore: 0,
  guestScore: 0,
  message: ""
};

// --- Firebase Auth Statusu ---
observeOnlineUser((user) => {
  const statusEl = document.getElementById("onlineStatusText");
  if (statusEl) {
    statusEl.textContent = user ? "Onlayn hazırdır" : "Oflayn";
  }
});

// --- Onlayn Otaq Düymələri ---
const createBtn = document.getElementById("createOnlineRoomBtn");
const joinBtn = document.getElementById("joinOnlineRoomBtn");
const codeInput = document.getElementById("onlineRoomCodeInput");
const infoEl = document.getElementById("onlineRoomInfo");

function getSelectedGameMode() {
  const activeModeBtn = document.querySelector("[data-mode].active, .mode-btn.active");
  if (activeModeBtn && activeModeBtn.dataset.mode) {
    return activeModeBtn.dataset.mode;
  }
  return "101";
}

function getSelectedSeatCount() {
  const activeSeatBtn = document.querySelector("[data-seats].active, .seat-btn.active");
  if (activeSeatBtn && activeSeatBtn.dataset.seats) {
    return Number(activeSeatBtn.dataset.seats) || 2;
  }
  return 2;
}

// --- Yeni Raund / Oyun Başlatma ---
function createInitialMatchState(mode = "101") {
  const deck = shuffleDeck(createDeck());
  const { hands, boneyard } = dealHands(deck, 2, 7);
  const hostHand = hands[0];
  const guestHand = hands[1];

  // İlk gedişi kim edəcək (ən böyük qoşa və ya host)
  let starter = "host";
  for (let d = 6; d >= 0; d--) {
    if (guestHand.some((t) => t[0] === d && t[1] === d)) {
      starter = "guest";
      break;
    }
    if (hostHand.some((t) => t[0] === d && t[1] === d)) {
      starter = "host";
      break;
    }
  }

  return {
    mode,
    status: "playing",
    turn: starter,
    board: [],
    leftEnd: null,
    rightEnd: null,
    boneyard,
    hostHand,
    guestHand,
    hostScore: 0,
    guestScore: 0,
    message: starter === "host" ? "Oyunçu 1 başlayır" : "Oyunçu 2 başlayır"
  };
}

// --- Firestore-a Vəziyyəti Göndər ---
async function syncStateToCloud() {
  if (!isOnlineMatch || !activeOnlineCode || isApplyingRemoteState) return;
  try {
    await pushOnlineGameState(activeOnlineCode, JSON.stringify(gameState));
  } catch (err) {
    console.error("Sinxronizasiya xətası:", err);
  }
}

// --- Oyun Masasını Ekranda Aç və Çək ---
function openGameArena() {
  const setupScreen = document.querySelector("#setupScreen, .setup-screen, .lobby-screen, main > section:first-child");
  const gameScreen = document.querySelector("#gameScreen, #boardScreen, .game-screen, .arena");

  if (setupScreen && gameScreen && setupScreen !== gameScreen) {
    setupScreen.style.display = "none";
    gameScreen.style.display = "block";
  }

  renderGameUI();
}

function getMyHand() {
  if (!isOnlineMatch) return gameState.hostHand;
  return activeOnlineRole === "guest" ? gameState.guestHand : gameState.hostHand;
}

function getOpponentHand() {
  if (!isOnlineMatch) return gameState.guestHand;
  return activeOnlineRole === "guest" ? gameState.hostHand : gameState.guestHand;
}

function isMyTurn() {
  if (!isOnlineMatch) return gameState.turn === "host";
  return gameState.turn === activeOnlineRole;
}

// --- Ekranda Lövhəni və Daşları Yenilə ---
function renderGameUI() {
  let arena = document.getElementById("onlineLiveArena");
  if (!arena) {
    arena = document.createElement("div");
    arena.id = "onlineLiveArena";
    arena.style.cssText =
      "margin-top:16px;padding:16px;border-radius:16px;background:#0d2b1d;border:1px solid rgba(255,255,255,0.18);color:#fff;font-family:sans-serif;";
    const hostContainer = document.getElementById("onlineRoomBox") || document.body;
    hostContainer.insertAdjacentElement("afterend", arena);
  }

  const myHand = getMyHand();
  const oppHand = getOpponentHand();
  const myScore = activeOnlineRole === "guest" ? gameState.guestScore : gameState.hostScore;
  const oppScore = activeOnlineRole === "guest" ? gameState.hostScore : gameState.guestScore;
  const turnLabel = isMyTurn() ? "🟢 Sənin növbəndir" : "⏳ Rəqibin növbəsidir";

  arena.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <div>
        <strong>Rejim: ${gameState.mode}</strong> |
        <span>Otaq: ${activeOnlineCode || "Oflayn"}</span>
      </div>
      <div style="font-weight:bold;color:#f5b942;">${turnLabel}</div>
      <div>Sən: <strong>${myScore}</strong> | Rəqib: <strong>${oppScore}</strong></div>
    </div>

    <div style="margin-bottom:10px;font-size:13px;color:#cde4d6;">
      Rəqibin daşları: <strong>${oppHand.length}</strong> ədəd |
      Bazar: <strong>${gameState.boneyard.length}</strong> daş
    </div>

    <div id="liveBoardArea" style="min-height:76px;padding:12px;border-radius:12px;background:rgba(0,0,0,0.35);display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;margin-bottom:14px;">
      ${
        gameState.board.length === 0
          ? '<span style="opacity:0.65;">Masa boşdur — ilk daşı qoy</span>'
          : gameState.board
              .map(
                (t) =>
                  `<span style="display:inline-flex;align-items:center;justify-content:center;padding:8px 10px;border-radius:8px;background:#f7f4eb;color:#111;font-weight:bold;font-size:15px;box-shadow:0 2px 5px rgba(0,0,0,0.4);">[${t[0]}|${t[1]}]</span>`
              )
              .join("")
      }
    </div>

    <div style="margin-bottom:8px;font-size:13px;color:#f5b942;">${gameState.message || ""}</div>

    <div style="display:flex;gap:8px;margin-bottom:12px;">
      <button id="liveDrawBtn" type="button" style="padding:8px 14px;border-radius:8px;border:none;background:#e09f3e;color:#111;font-weight:bold;cursor:pointer;">
        Bazardan çək (${gameState.boneyard.length})
      </button>
      <button id="livePassBtn" type="button" style="padding:8px 14px;border-radius:8px;border:1px solid rgba(255,255,255,0.25);background:transparent;color:#fff;cursor:pointer;">
        Pas keç
      </button>
    </div>

    <div style="font-size:13px;margin-bottom:6px;">Sənin əlindəki daşlar (qoymaq üçün toxun):</div>
    <div id="liveMyHandArea" style="display:flex;flex-wrap:wrap;gap:8px;">
      ${myHand
        .map((tile, idx) => {
          const playable =
            gameState.status === "playing" &&
            isMyTurn() &&
            canPlayTile(tile, gameState.leftEnd, gameState.rightEnd);
          return `<button data-tile-idx="${idx}" type="button" style="padding:10px 12px;border-radius:10px;border:${
            playable ? "2px solid #52b788" : "1px solid rgba(255,255,255,0.2)"
          };background:${playable ? "#ffffff" : "#cfc9bc"};color:#111;font-weight:bold;font-size:16px;cursor:${
            playable ? "pointer" : "not-allowed"
          };opacity:${playable ? "1" : "0.75"};">[${tile[0]}|${tile[1]}]</button>`;
        })
        .join("")}
    </div>
  `;

  // Daşa klikləmə
  arena.querySelectorAll("[data-tile-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.tileIdx);
      handlePlayTile(idx);
    });
  });

  // Bazardan çəkmə
  const drawBtn = document.getElementById("liveDrawBtn");
  if (drawBtn) {
    drawBtn.addEventListener("click", handleDrawFromBoneyard);
  }

  // Pas keçmə
  const passBtn = document.getElementById("livePassBtn");
  if (passBtn) {
    passBtn.addEventListener("click", handlePassTurn);
  }
}

// --- Gediş Etmək ---
async function handlePlayTile(tileIndex) {
  if (gameState.status !== "playing" || !isMyTurn()) return;

  const role = isOnlineMatch ? activeOnlineRole : "host";
  const hand = role === "host" ? gameState.hostHand : gameState.guestHand;
  const tile = hand[tileIndex];
  if (!tile) return;

  if (!canPlayTile(tile, gameState.leftEnd, gameState.rightEnd)) {
    gameState.message = "Bu daş masaya uyğun gəlmir!";
    renderGameUI();
    return;
  }

  const result = playTileOnBoard(
    gameState.board,
    tile,
    gameState.leftEnd,
    gameState.rightEnd
  );

  gameState.board = result.board;
  gameState.leftEnd = result.leftEnd;
  gameState.rightEnd = result.rightEnd;
  hand.splice(tileIndex, 1);

  // Əl bitdisə raundu bitir
  if (hand.length === 0) {
    const oppHand = role === "host" ? gameState.guestHand : gameState.hostHand;
    const pts = calculateHandPoints(oppHand);
    if (role === "host") gameState.hostScore += pts;
    else gameState.guestScore += pts;

    gameState.message = `Raund bitdi! +${pts} xal qazanıldı. Yeni raund başlayır...`;
    renderGameUI();
    await syncStateToCloud();

    setTimeout(async () => {
      const nextRound = createInitialMatchState(gameState.mode);
      nextRound.hostScore = gameState.hostScore;
      nextRound.guestScore = gameState.guestScore;
      gameState = nextRound;
      renderGameUI();
      await syncStateToCloud();
    }, 2000);
    return;
  }

  // Telefon 365 rejimində ucların cəmi 5-ə bölünürsə xal yaz
  if (gameState.mode === "365" && typeof calculatePhone365Points === "function") {
    const p365 = calculatePhone365Points(gameState.leftEnd, gameState.rightEnd);
    if (p365 > 0) {
      if (role === "host") gameState.hostScore += p365;
      else gameState.guestScore += p365;
      gameState.message = `Telefon xalı: +${p365}!`;
    } else {
      gameState.message = "";
    }
  } else {
    gameState.message = "";
  }

  gameState.turn = role === "host" ? "guest" : "host";
  renderGameUI();
  await syncStateToCloud();

  if (!isOnlineMatch && gameState.turn === "guest") {
    setTimeout(runBotTurn, 700);
  }
}

async function handleDrawFromBoneyard() {
  if (gameState.status !== "playing" || !isMyTurn()) return;
  if (gameState.boneyard.length === 0) {
    gameState.message = "Bazar boşdur!";
    renderGameUI();
    return;
  }

  const role = isOnlineMatch ? activeOnlineRole : "host";
  const hand = role === "host" ? gameState.hostHand : gameState.guestHand;
  const drawn = gameState.boneyard.pop();
  hand.push(drawn);
  gameState.message = `Bazardan [${drawn[0]}|${drawn[1]}] çəkildi.`;

  renderGameUI();
  await syncStateToCloud();
}

async function handlePassTurn() {
  if (gameState.status !== "playing" || !isMyTurn()) return;
  if (gameState.boneyard.length > 0) {
    gameState.message = "Bazarda daş var, əvvəlcə bazardan çək!";
    renderGameUI();
    return;
  }

  const role = isOnlineMatch ? activeOnlineRole : "host";
  gameState.turn = role === "host" ? "guest" : "host";
  gameState.message = "Pas keçildi.";

  renderGameUI();
  await syncStateToCloud();

  if (!isOnlineMatch && gameState.turn === "guest") {
    setTimeout(runBotTurn, 700);
  }
}

// --- Oflayn Bot Gedişi ---
function runBotTurn() {
  if (isOnlineMatch || gameState.turn !== "guest" || gameState.status !== "playing") return;

  let playableIdx = gameState.guestHand.findIndex((t) =>
    canPlayTile(t, gameState.leftEnd, gameState.rightEnd)
  );

  while (playableIdx === -1 && gameState.boneyard.length > 0) {
    gameState.guestHand.push(gameState.boneyard.pop());
    playableIdx = gameState.guestHand.findIndex((t) =>
      canPlayTile(t, gameState.leftEnd, gameState.rightEnd)
    );
  }

  if (playableIdx !== -1) {
    const tile = gameState.guestHand.splice(playableIdx, 1)[0];
    const res = playTileOnBoard(gameState.board, tile, gameState.leftEnd, gameState.rightEnd);
    gameState.board = res.board;
    gameState.leftEnd = res.leftEnd;
    gameState.rightEnd = res.rightEnd;
    gameState.message = `Bot [${tile[0]}|${tile[1]}] qoydu.`;
  } else {
    gameState.message = "Bot pas keçdi.";
  }

  gameState.turn = "host";
  renderGameUI();
}

// --- Onlayn Otaq Yarat (Oyunçu 1 / Host) ---
if (createBtn) {
  createBtn.addEventListener("click", async () => {
    try {
      const mode = getSelectedGameMode();
      const res = await createOnlineRoom({ playerName: "Oyunçu 1", mode });
      isOnlineMatch = true;
      activeOnlineCode = res.code;
      activeOnlineRole = "host";

      if (infoEl) {
        infoEl.textContent = `Otaq kodu: ${res.code} — qardaşının qoşulması gözlənilir...`;
      }

      if (unsubscribeRoom) unsubscribeRoom();
      unsubscribeRoom = subscribeToRoom(res.code, async (data) => {
        if (data.status === "playing") {
          // Qardaşın yeni qoşulubsa, masanı qur və göndər
          if (!data.gameState) {
            gameState = createInitialMatchState(data.mode || mode);
            if (infoEl) infoEl.textContent = `Otaq ${res.code}: Oyun başladı!`;
            openGameArena();
            await syncStateToCloud();
          } else {
            isApplyingRemoteState = true;
            gameState = JSON.parse(data.gameState);
            if (infoEl) infoEl.textContent = `Otaq ${res.code}: Rəqib oyundadır`;
            openGameArena();
            isApplyingRemoteState = false;
          }
        }
      });
    } catch (err) {
      if (infoEl) infoEl.textContent = err.message;
    }
  });
}

// --- Onlayn Otağa Qoşul (Oyunçu 2 / Guest) ---
if (joinBtn) {
  joinBtn.addEventListener("click", async () => {
    try {
      const res = await joinOnlineRoom({
        code: codeInput?.value,
        playerName: "Oyunçu 2"
      });
      isOnlineMatch = true;
      activeOnlineCode = res.code;
      activeOnlineRole = "guest";

      if (infoEl) {
        infoEl.textContent = `Otaq ${res.code}-ə qoşuldun! Masa yüklənir...`;
      }

      if (unsubscribeRoom) unsubscribeRoom();
      unsubscribeRoom = subscribeToRoom(res.code, (data) => {
        if (data.gameState) {
          isApplyingRemoteState = true;
          gameState = JSON.parse(data.gameState);
          if (infoEl) infoEl.textContent = `Otaq ${res.code}: Canlı oyun`;
          openGameArena();
          isApplyingRemoteState = false;
        }
      });
    } catch (err) {
      if (infoEl) infoEl.textContent = err.message;
    }
  });
}

// --- Oflayn "Oyuna başla" düyməsi üçün dəstək ---
document.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const text = (btn.textContent || "").toLowerCase();
  if (text.includes("oyuna başla") || text.includes("başla")) {
    isOnlineMatch = false;
    activeOnlineCode = null;
    activeOnlineRole = null;
    gameState = createInitialMatchState(getSelectedGameMode());
    openGameArena();
  }
});
