import {
  createGame,
  drawTile,
  getPlayableEnds,
  getPlayableTiles,
  passTurn,
  playTile,
  startNextRound,
} from "./domino.mjs";
import { db, auth, initFirebaseAuth } from "./firebase.mjs";
import {
  observeOnlineUser,
  createOnlineRoom,
  joinOnlineRoom,
  subscribeToRoom,
  pushOnlineGameState
} from "./online.mjs";

import {
  choosePhoneBotMove,
  createPhoneGame,
  drawPhoneTile,
  getPlayableMoves,
  passPhoneTurn,
  playPhoneTile,
  startNextPhoneRound,
} from "./phone365.mjs";
import { calculateSnakeLayout } from "./layout.mjs";

const $ = (selector) => document.querySelector(selector);
const homeScreen = $("#home-screen");
const gameScreen = $("#game-screen");
const rulesDialog = $("#rules-dialog");
const toast = $("#toast");
let playerCount = 2;
let game = null;
let selectedTileId = null;
let aiTimer = null;
let toastTimer = null;
let gameMode = "101";
let phoneGame = null;
let phoneDifficulty = "orta";
let draggingTileId = null;
let suppressTileClickUntil = 0;
let firebaseUser = null;
initFirebaseAuth((user) => {
  firebaseUser = user;
  if (user) {
    console.log("Onlayn sistem hazırdır:", user.uid);
  }
});
let activeOnlineCode = null;
let activeOnlineRole = null;
let unsubscribeRoom = null;

observeOnlineUser((user) => {
  const statusEl = document.getElementById("onlineStatusText");
  if (statusEl) {
    statusEl.textContent = user ? "Onlayn hazırdır" : "Oflayn";
  }
});

const createBtn = document.getElementById("createOnlineRoomBtn");
const joinBtn = document.getElementById("joinOnlineRoomBtn");
const codeInput = document.getElementById("onlineRoomCodeInput");
const infoEl = document.getElementById("onlineRoomInfo");

if (createBtn) {
  createBtn.addEventListener("click", async () => {
    try {
      const res = await createOnlineRoom({ playerName: "Oyunçu 1", mode: "101" });
      activeOnlineCode = res.code;
      activeOnlineRole = res.role;
      if (infoEl) infoEl.textContent = `Otaq kodu: ${res.code} — rəqib gözlənilir...`;
      if (unsubscribeRoom) unsubscribeRoom();
      unsubscribeRoom = subscribeToRoom(res.code, (data) => {
        if (data.status === "playing" && infoEl) {
          infoEl.textContent = `Otaq ${res.code}: ${data.guestName || "Rəqib"} qoşuldu!`;
        }
      });
    } catch (err) {
      if (infoEl) infoEl.textContent = err.message;
    }
  });
}

if (joinBtn) {
  joinBtn.addEventListener("click", async () => {
    try {
      const res = await joinOnlineRoom({ code: codeInput?.value, playerName: "Oyunçu 2" });
      activeOnlineCode = res.code;
      activeOnlineRole = res.role;
      if (infoEl) infoEl.textContent = `Otaq ${res.code}-ə qoşuldun!`;
      if (unsubscribeRoom) unsubscribeRoom();
      unsubscribeRoom = subscribeToRoom(res.code, (data) => {
        if (data.gameState) {
          console.log("Rəqibdən gələn oyun vəziyyəti:", data.gameState);
        }
      });
    } catch (err) {
      if (infoEl) infoEl.textContent = err.message;
    }
  });
}



function pipMarkup(value) {
  const positions = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  return Array.from({ length: 9 }, (_, index) => (
    `<i class="${(positions[value] ?? []).includes(index) ? "pip" : ""}"></i>`
  )).join("");
}

function tileMarkup(tile, className = "", style = "") {
  return `<span class="tile ${className}" ${style ? `style="${style}"` : ""} aria-label="${tile.a} və ${tile.b}">
    <span class="tile-half">${pipMarkup(tile.a)}</span>
    <span class="tile-divider"></span>
    <span class="tile-half">${pipMarkup(tile.b)}</span>
  </span>`;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2400);
}

const boardViews = new WeakMap();

function getBoardView(viewport) {
  if (boardViews.has(viewport)) return boardViews.get(viewport);
  const state = { scale: 1, tx: 0, ty: 0, pointers: new Map(), gesture: null };
  boardViews.set(viewport, state);
  return state;
}

function applyBoardTransform(viewport) {
  const state = getBoardView(viewport);
  const stage = viewport.querySelector(".chain-stage");
  if (!stage) return;
  stage.style.transform = `translate(${state.tx}px, ${state.ty}px) scale(${state.scale})`;
}

function fitBoardToViewport(viewport) {
  const stage = viewport.querySelector(".chain-stage");
  if (!stage) return;
  const state = getBoardView(viewport);
  const tiles = [...stage.querySelectorAll(".snake-tile")];
  if (tiles.length === 0) return;
  const positions = tiles.map((tile) => ({
    left: Number.parseFloat(tile.style.left) - Number.parseFloat(tile.style.width) / 2,
    top: Number.parseFloat(tile.style.top) - Number.parseFloat(tile.style.height) / 2,
    right: Number.parseFloat(tile.style.left) + Number.parseFloat(tile.style.width) / 2,
    bottom: Number.parseFloat(tile.style.top) + Number.parseFloat(tile.style.height) / 2,
  }));
  const bounds = {
    left: Math.min(...positions.map((item) => item.left)),
    top: Math.min(...positions.map((item) => item.top)),
    right: Math.max(...positions.map((item) => item.right)),
    bottom: Math.max(...positions.map((item) => item.bottom)),
  };
  const availableWidth = Math.max(120, viewport.clientWidth - 24);
  const availableHeight = Math.max(120, viewport.clientHeight - 24);
  const scale = Math.min(
    availableWidth / Math.max(1, bounds.right - bounds.left),
    availableHeight / Math.max(1, bounds.bottom - bounds.top),
    1,
  );
  state.scale = Math.max(.45, scale);
  state.tx = (viewport.clientWidth - (bounds.right - bounds.left) * state.scale) / 2 - bounds.left * state.scale;
  state.ty = (viewport.clientHeight - (bounds.bottom - bounds.top) * state.scale) / 2 - bounds.top * state.scale;
  applyBoardTransform(viewport);
}

function setupBoardPanZoom(viewport) {
  const state = getBoardView(viewport);
  if (viewport.dataset.panZoomReady === "true") return;
  viewport.dataset.panZoomReady = "true";
  viewport.classList.add("panzoom");

  const pointerDistance = () => {
    const points = [...state.pointers.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };

  viewport.addEventListener("pointerdown", (event) => {
    viewport.setPointerCapture(event.pointerId);
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (state.pointers.size === 1) {
      state.gesture = { tx: state.tx, ty: state.ty, x: event.clientX, y: event.clientY };
    } else if (state.pointers.size === 2) {
      state.gesture = { scale: state.scale, distance: pointerDistance() };
    }
  });
  viewport.addEventListener("pointermove", (event) => {
    if (!state.pointers.has(event.pointerId)) return;
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (state.pointers.size === 1 && state.gesture) {
      state.tx = state.gesture.tx + event.clientX - state.gesture.x;
      state.ty = state.gesture.ty + event.clientY - state.gesture.y;
    } else if (state.pointers.size === 2 && state.gesture?.distance) {
      const distance = pointerDistance();
      state.scale = Math.max(.45, Math.min(2.5, state.gesture.scale * distance / state.gesture.distance));
    }
    applyBoardTransform(viewport);
  });
  const endPointer = (event) => {
    state.pointers.delete(event.pointerId);
    if (state.pointers.size === 1) {
      const point = [...state.pointers.values()][0];
      state.gesture = { tx: state.tx, ty: state.ty, x: point.x, y: point.y };
    } else {
      state.gesture = null;
    }
  };
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);
  viewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    state.scale = Math.max(.45, Math.min(2.5, state.scale * (event.deltaY > 0 ? .9 : 1.1)));
    applyBoardTransform(viewport);
  }, { passive: false });
  const observer = new ResizeObserver(() => fitBoardToViewport(viewport));
  observer.observe(viewport);
}

function getTileEnds(tileId) {
  if (gameMode === "phone365") {
    return getPlayableMoves(phoneGame)
      .filter((move) => move.tile.id === tileId)
      .map((move) => move.end);
  }
  const tile = game.players[game.currentPlayer].hand.find((item) => item.id === tileId);
  if (!tile) return [];
  const ends = getPlayableEnds(game, tile);
  return ["left", "right"].filter((end) => ends[end]);
}

function getOpenValues() {
  if (gameMode === "phone365") {
    const first = phoneGame.placed[0]?.tile;
    const last = phoneGame.placed.at(-1)?.tile;
    return first && last ? { left: first.a, right: last.b } : null;
  }
  if (!game?.board.length) return null;
  return { left: game.board[0].a, right: game.board.at(-1).b };
}

function playMove(tileId, end) {
  if (gameMode === "phone365") {
    phoneGame = playPhoneTile(phoneGame, tileId, end);
    game = phoneGame;
    afterPhoneAction();
  } else {
    game = playTile(game, tileId, end);
    afterAction();
  }
}

function selectHandTile(tileId) {
  safely(() => {
    const legalEnds = getTileEnds(tileId);
    const openValues = getOpenValues();
    if (legalEnds.length === 1 || (
      legalEnds.length === 2 && openValues && openValues.left === openValues.right
    )) {
      playMove(tileId, legalEnds[0] ?? "right");
      return;
    }
    selectedTileId = selectedTileId === tileId ? null : tileId;
    render();
  });
}

function getDropEnd(tileId, event, viewport) {
  const legalEnds = getTileEnds(tileId);
  if (legalEnds.length === 1) return legalEnds[0];
  if (legalEnds.length === 0) return null;
  const openValues = getOpenValues();
  if (openValues?.left === openValues?.right) return "right";
  const tiles = viewport.querySelectorAll(".snake-tile");
  if (tiles.length < 2) {
    const bounds = tiles[0]?.getBoundingClientRect();
    return bounds && event.clientX > bounds.left + bounds.width / 2 ? "right" : "left";
  }
  const centers = [tiles[0], tiles[tiles.length - 1]].map((tile) => {
    const bounds = tile.getBoundingClientRect();
    return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  });
  const distance = (point) => Math.hypot(point.x - event.clientX, point.y - event.clientY);
  return distance(centers[0]) <= distance(centers[1]) ? "left" : "right";
}

function setupBoardDrop(viewport) {
  if (viewport.dataset.dropReady === "true") return;
  viewport.dataset.dropReady = "true";
  viewport.addEventListener("dragover", (event) => {
    if (!draggingTileId) return;
    event.preventDefault();
    viewport.classList.add("drop-ready");
  });
  viewport.addEventListener("dragleave", (event) => {
    if (!viewport.contains(event.relatedTarget)) viewport.classList.remove("drop-ready");
  });
  viewport.addEventListener("drop", (event) => {
    event.preventDefault();
    viewport.classList.remove("drop-ready");
    const tileId = event.dataTransfer?.getData("text/plain") || draggingTileId;
    if (!tileId) return;
    const end = getDropEnd(tileId, event, viewport);
    draggingTileId = null;
    suppressTileClickUntil = Date.now() + 700;
    if (end) safely(() => playMove(tileId, end));
  });
}

function renderScores() {
  const teams = game.players.length === 4;
  $("#score-row").innerHTML = game.players.map((player, index) => {
    const teamName = `Komanda ${player.team === 0 ? "A" : "B"}`;
    const score = teams ? game.teamScores[player.team] : player.score;
    return `
      <div class="score-card ${index === game.currentPlayer && game.status === "playing" ? "active" : ""}">
        <span class="player-avatar">${player.isHuman ? "SƏN" : "B" + index}</span>
        <span class="player-name">${player.name}</span>
        ${teams ? `<span class="team-name">${teamName}</span>` : ""}
        <strong>${score}<small> xal${teams ? " · komanda" : ""}</small></strong>
        <span class="tile-count">${player.isHuman ? `${player.hand.length} daş` : `${player.hand.length} daş qalıb`}</span>
        ${player.isHuman ? "" : `<span class="opponent-backs" aria-label="${player.hand.length} gizli rəqib daşı">${Array.from({ length: Math.min(player.hand.length, 7) }, () => '<i></i>').join("")}</span>`}
      </div>`;
  }).join("");
}

function winnerLabel(players, index) {
  const winner = players[index];
  return players.length === 4 ? `Komanda ${winner.team === 0 ? "A" : "B"}` : winner.name;
}

function renderBoard() {
  if (gameMode === "phone365") {
    renderPhoneBoard();
    return;
  }
  $("#stock-count").textContent = `Ehtiyat · ${game.stock.length}`;
  const viewport = $("#domino-chain");
  setupBoardDrop(viewport);
  const layout = calculateSnakeLayout(
    game.board.length,
    720,
    400,
    game.board.flatMap((tile, index) => tile.a === tile.b ? [index] : []),
  );
  viewport.innerHTML = `<div class="chain-stage">${game.board.map((tile, index) => {
    const position = layout.positions[index];
    const doubleClass = tile.a === tile.b ? "double-tile" : "";
    const lastClass = tile.id === game.lastPlacedId ? "last-placed" : "";
    const orientationClass = position.rotation === 90 ? "vertical-tile" : "";
    const style = `left:${position.x}px;top:${position.y}px;width:${position.width}px;height:${position.height}px;transform:translate(-50%,-50%);`;
    return tileMarkup(tile, `snake-tile ${doubleClass} ${orientationClass} ${lastClass}`, style);
  }).join("")}</div>`;
  setupBoardPanZoom(viewport);
  requestAnimationFrame(() => fitBoardToViewport(viewport));
}

function renderPhoneBoard() {
  $("#stock-count").textContent = `Ehtiyat · ${phoneGame.stock.length}`;
  const placedTiles = phoneGame.placed;
  const viewport = $("#domino-chain");
  setupBoardDrop(viewport);
  if (placedTiles.length === 0) {
    viewport.replaceChildren();
    return;
  }
  const layout = calculateSnakeLayout(
    placedTiles.length,
    720,
    400,
    placedTiles.flatMap(({ tile }, index) => tile.a === tile.b ? [index] : []),
  );
  viewport.innerHTML = `<div class="chain-stage">${placedTiles.map(({ tile }, index) => {
    const position = layout.positions[index];
    const isDouble = tile.a === tile.b;
    const lastClass = tile.id === phoneGame.lastPlacedId ? "last-placed" : "";
    const orientationClass = position.rotation === 90 ? "vertical-tile" : "";
    const style = `left:${position.x}px;top:${position.y}px;width:${position.width}px;height:${position.height}px;transform:translate(-50%,-50%);`;
    return tileMarkup(tile, `snake-tile ${isDouble ? "double-tile" : ""} ${orientationClass} ${lastClass}`, style);
  }).join("")}</div>`;
  setupBoardPanZoom(viewport);
  requestAnimationFrame(() => fitBoardToViewport(viewport));
}

function renderActions() {
  const actions = $("#table-actions");
  if (gameMode === "phone365") {
    renderPhoneActions(actions);
    return;
  }
  const player = game.players[game.currentPlayer];
  const playable = getPlayableTiles(game);
  if (game.status === "roundOver" || game.status === "matchOver") {
    const winner = game.players[game.roundWinner];
    const winnerName = winnerLabel(game.players, game.roundWinner);
    const message = game.status === "matchOver"
      ? `${winnerName} oyunu ${game.players.length === 4 ? game.teamScores[winner.team] : winner.score} xalla qazandı!`
      : `${winnerName} bu əli qazandı · +${game.roundPoints} xal`;
    actions.innerHTML = `<div class="round-result"><strong>${message}</strong>
      ${game.status === "roundOver" ? '<button class="primary-button next-round">Növbəti əl →</button>' : '<button class="primary-button new-game">Yenidən oyna →</button>'}</div>`;
    actions.querySelector(".next-round")?.addEventListener("click", () => {
      game = startNextRound(game);
      selectedTileId = null;
      render();
      runBotIfNeeded();
    });
    actions.querySelector(".new-game")?.addEventListener("click", () => {
      game = createGame(playerCount);
      selectedTileId = null;
      render();
      runBotIfNeeded();
    });
    return;
  }
  if (!player.isHuman) {
    actions.innerHTML = '<div class="bot-thinking"><span class="thinking-dots">•••</span> Rəqib fikirləşir</div>';
    return;
  }
  if (selectedTileId) {
    const tile = player.hand.find((item) => item.id === selectedTileId);
    const ends = tile ? getPlayableEnds(game, tile) : { left: false, right: false };
    actions.innerHTML = `<span class="action-hint">Daşı hara qoşaq?</span>
      <button class="end-button" data-end="left" ${ends.left ? "" : "disabled"}>← Sol uca</button>
      <button class="end-button" data-end="right" ${ends.right ? "" : "disabled"}>Sağ uca →</button>`;
    actions.querySelectorAll(".end-button:not(:disabled)").forEach((button) => {
      button.addEventListener("click", () => safely(() => {
        game = playTile(game, selectedTileId, button.dataset.end);
        selectedTileId = null;
        afterAction();
      }));
    });
    return;
  }
  if (playable.length === 0 && game.stock.length > 0) {
    actions.innerHTML = '<button class="secondary-button draw-button">Daş götür <span>＋</span></button>';
    actions.querySelector(".draw-button").addEventListener("click", () => safely(() => {
      const tile = drawTile(game);
      showToast(`${tile.a}–${tile.b} daşı götürdün`);
      render();
    }));
    return;
  }
  if (playable.length === 0) {
    actions.innerHTML = '<button class="secondary-button pass-button">Gedişi ötür <span>→</span></button>';
    actions.querySelector(".pass-button").addEventListener("click", () => safely(() => {
      game = passTurn(game);
      afterAction();
    }));
    return;
  }
  actions.innerHTML = '<span class="action-hint">Oynamaq üçün əlindəki daşa toxun</span>';
}

function renderPhoneActions(actions) {
  const player = phoneGame.players[phoneGame.currentPlayer];
  if (phoneGame.status === "roundOver" || phoneGame.status === "matchOver") {
    const winner = phoneGame.players[phoneGame.roundWinner];
    const winnerName = winnerLabel(phoneGame.players, phoneGame.roundWinner);
    const message = phoneGame.status === "matchOver"
      ? `${winnerName} oyunu ${phoneGame.players.length === 4 ? phoneGame.teamScores[winner.team] : winner.score} xalla qazandı!`
      : `${winnerName} bu əli ${phoneGame.roundPoints} xalla qazandı`;
    actions.innerHTML = `<div class="round-result"><strong>${message}</strong>
      ${phoneGame.status === "roundOver"
        ? '<button class="primary-button phone-next-round">Növbəti əl →</button>'
        : '<button class="primary-button phone-new-game">Yenidən oyna →</button>'}</div>`;
    actions.querySelector(".phone-next-round")?.addEventListener("click", () => {
      phoneGame = startNextPhoneRound(phoneGame);
      game = phoneGame;
      selectedTileId = null;
      render();
      runPhoneBotIfNeeded();
    });
    actions.querySelector(".phone-new-game")?.addEventListener("click", () => {
      phoneGame = createPhoneGame(playerCount);
      game = phoneGame;
      selectedTileId = null;
      render();
      runPhoneBotIfNeeded();
    });
    return;
  }
  if (!player.isHuman) {
    actions.innerHTML = '<div class="bot-thinking"><span class="thinking-dots">•••</span> Rəqib fikirləşir</div>';
    return;
  }
  if (selectedTileId) {
    const tile = player.hand.find((item) => item.id === selectedTileId);
    const moves = tile
      ? getPlayableMoves(phoneGame).filter((move) => move.tile.id === selectedTileId)
      : [];
    actions.innerHTML = `<span class="action-hint">Daşı hansı uca qoşaq?</span>
      <button class="end-button phone-end-button" data-end="left"
        ${moves.some((move) => move.end === "left") ? "" : "disabled"}>← Sol uc</button>
      <button class="end-button phone-end-button" data-end="right"
        ${moves.some((move) => move.end === "right") ? "" : "disabled"}>Sağ uc →</button>`;
    actions.querySelectorAll(".phone-end-button:not(:disabled)").forEach((button) => {
      button.addEv
