import {
  createGame,
  drawTile,
  getPlayableEnds,
  getPlayableTiles,
  passTurn,
  playTile,
  startNextRound,
} from "./domino.mjs";
import {
  choosePhoneBotMove,
  createPhoneGame,
  drawPhoneTile,
  getPlayableMoves,
  passPhoneTurn,
  playPhoneTile,
  scoreOpenArms,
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

function renderScores() {
  $("#score-row").innerHTML = game.players.map((player, index) => `
    <div class="score-card ${index === game.currentPlayer && game.status === "playing" ? "active" : ""}">
      <span class="player-avatar">${player.isHuman ? "SƏN" : "B" + index}</span>
      <span class="player-name">${player.name}</span>
      <strong>${player.score}<small> xal</small></strong>
      <span class="tile-count">${player.isHuman ? `${player.hand.length} daş` : `${player.hand.length} daş qalıb`}</span>
      ${player.isHuman ? "" : `<span class="opponent-backs" aria-label="${player.hand.length} gizli rəqib daşı">${Array.from({ length: Math.min(player.hand.length, 7) }, () => '<i></i>').join("")}</span>`}
    </div>`).join("");
}

function renderBoard() {
  if (gameMode === "phone365") {
    renderPhoneBoard();
    return;
  }
  $("#stock-count").textContent = `Ehtiyat · ${game.stock.length}`;
  const viewport = $("#domino-chain");
  const layout = calculateSnakeLayout(game.board.length, 720, 400);
  viewport.innerHTML = `<div class="chain-stage">${game.board.map((tile, index) => {
    const position = layout.positions[index];
    const doubleClass = tile.a === tile.b ? "double-tile" : "";
    const lastClass = tile.id === game.lastPlacedId ? "last-placed" : "";
    const isDouble = tile.a === tile.b;
    const renderedWidth = isDouble && position.rotation === 0 ? 30 : position.width;
    const renderedHeight = isDouble && position.rotation === 0 ? 54 : position.height;
    const rotation = position.rotation + (isDouble && position.rotation === 0 ? 90 : 0);
    const style = `left:${position.x}px;top:${position.y}px;width:${renderedWidth}px;height:${renderedHeight}px;transform:translate(-50%,-50%) rotate(${rotation}deg);`;
    return tileMarkup(tile, `snake-tile ${doubleClass} ${lastClass}`, style);
  }).join("")}</div>`;
  setupBoardPanZoom(viewport);
  requestAnimationFrame(() => fitBoardToViewport(viewport));
}

function renderPhoneBoard() {
  $("#stock-count").textContent = `Ehtiyat · ${phoneGame.stock.length}`;
  const placedTiles = phoneGame.placed.slice(1);
  const viewport = $("#domino-chain");
  if (placedTiles.length === 0) {
    viewport.replaceChildren();
    return;
  }
  const layout = calculateSnakeLayout(placedTiles.length, 720, 400);
  viewport.innerHTML = `<div class="chain-stage">${placedTiles.map(({ tile }, index) => {
    const position = layout.positions[index];
    const isDouble = tile.a === tile.b;
    const renderedWidth = isDouble && position.rotation === 0 ? 30 : position.width;
    const renderedHeight = isDouble && position.rotation === 0 ? 54 : position.height;
    const rotation = position.rotation + (isDouble && position.rotation === 0 ? 90 : 0);
    const lastClass = tile.id === phoneGame.lastPlacedId ? "last-placed" : "";
    const style = `left:${position.x}px;top:${position.y}px;width:${renderedWidth}px;height:${renderedHeight}px;transform:translate(-50%,-50%) rotate(${rotation}deg);`;
    return tileMarkup(tile, `snake-tile ${isDouble ? "double-tile" : ""} ${lastClass}`, style);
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
    const message = game.status === "matchOver"
      ? `${winner.name} oyunu ${winner.score} xalla qazandı!`
      : `${winner.name} bu əli qazandı · +${game.roundPoints} xal`;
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
    const message = phoneGame.status === "matchOver"
      ? `${winner.name} oyunu ${winner.score} xalla qazandı!`
      : `${winner.name} bu əli ${phoneGame.roundPoints} xalla qazandı`;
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
    actions.innerHTML = `<span class="action-hint">İstiqaməti seç</span>
      ${["north", "east", "south", "west"].map((direction) => `
        <button class="end-button phone-arm-button" data-direction="${direction}"
          ${moves.some((move) => move.direction === direction) ? "" : "disabled"}>
          ${direction === "north" ? "↑" : direction === "east" ? "→" : direction === "south" ? "↓" : "←"}
          ${direction === "north" ? "Şimal" : direction === "east" ? "Şərq" : direction === "south" ? "Cənub" : "Qərb"}
        </button>`).join("")}`;
    actions.querySelectorAll(".phone-arm-button:not(:disabled)").forEach((button) => {
      button.addEventListener("click", () => safely(() => {
        phoneGame = playPhoneTile(phoneGame, selectedTileId, button.dataset.direction);
        game = phoneGame;
        selectedTileId = null;
        afterPhoneAction();
      }));
    });
    return;
  }
  if (getPlayableMoves(phoneGame).length === 0 && phoneGame.stock.length > 0) {
    actions.innerHTML = '<button class="secondary-button phone-draw-button">Daş götür <span>＋</span></button>';
    actions.querySelector(".phone-draw-button").addEventListener("click", () => safely(() => {
      const tile = drawPhoneTile(phoneGame);
      showToast(`${tile.a}–${tile.b} daşı götürdün`);
      render();
    }));
    return;
  }
  if (getPlayableMoves(phoneGame).length === 0) {
    actions.innerHTML = '<button class="secondary-button phone-pass-button">Gedişi ötür <span>→</span></button>';
    actions.querySelector(".phone-pass-button").addEventListener("click", () => safely(() => {
      phoneGame = passPhoneTurn(phoneGame);
      game = phoneGame;
      afterPhoneAction();
    }));
    return;
  }
  actions.innerHTML = '<span class="action-hint">Oynamaq üçün əlindəki daşa toxun</span>';
}

function renderHand() {
  const player = game.players[0];
  if (gameMode === "phone365") {
    const playableIds = new Set(getPlayableMoves(phoneGame).map((move) => move.tile.id));
    $("#hand-count").textContent = player.hand.length;
    $("#hand").innerHTML = player.hand.map((tile) => {
      const playable = phoneGame.currentPlayer === 0 && playableIds.has(tile.id);
      const selected = tile.id === selectedTileId;
      return `<button class="hand-tile ${playable ? "playable" : ""} ${selected ? "selected" : ""}"
        data-tile-id="${tile.id}" aria-label="${tile.a} və ${tile.b}${playable ? ", oynamaq olar" : ""}"
        ${game.currentPlayer !== 0 || !playable || phoneGame.status !== "playing" ? "disabled" : ""}>
        ${tileMarkup(tile)}</button>`;
    }).join("");
    $("#hand").querySelectorAll(".hand-tile:not(:disabled)").forEach((button) => {
      button.addEventListener("click", () => {
        selectedTileId = selectedTileId === button.dataset.tileId ? null : button.dataset.tileId;
        render();
      });
    });
    return;
  }
  $("#hand-count").textContent = player.hand.length;
  $("#hand").innerHTML = player.hand.map((tile) => {
    const playable = game.currentPlayer === 0 && (getPlayableEnds(game, tile).left || getPlayableEnds(game, tile).right);
    const selected = tile.id === selectedTileId;
    return `<button class="hand-tile ${playable ? "playable" : ""} ${selected ? "selected" : ""}"
      data-tile-id="${tile.id}" aria-label="${tile.a} və ${tile.b}${playable ? ", oynamaq olar" : ""}"
      ${game.currentPlayer !== 0 || !playable || game.status !== "playing" ? "disabled" : ""}>
      ${tileMarkup(tile)}</button>`;
  }).join("");
  $("#hand").querySelectorAll(".hand-tile:not(:disabled)").forEach((button) => {
    button.addEventListener("click", () => {
      selectedTileId = selectedTileId === button.dataset.tileId ? null : button.dataset.tileId;
      render();
    });
  });
}

function renderTurn() {
  const current = game.players[game.currentPlayer];
  const label = $("#turn-label");
  const targetLabel = $("#game-target-label");
  if (gameMode === "phone365") targetLabel.innerHTML = `365 HƏDƏF • <span id="round-label">${game.roundNumber}-Cİ ƏL</span>`;
  else targetLabel.innerHTML = `101 XAL • <span id="round-label">${game.roundNumber}-Cİ ƏL</span>`;
  if (game.status === "roundOver" || game.status === "matchOver") {
    label.textContent = "Əl başa çatdı";
  } else if (current.isHuman) {
    label.textContent = "Növbə sənindir";
  } else {
    label.textContent = `Növbə ${current.name}-də`;
  }
  $("#round-label").textContent = `${game.roundNumber}-Cİ ƏL`;
}

function render() {
  renderScores();
  renderBoard();
  renderTurn();
  renderHand();
  renderActions();
}

function safely(action) {
  try {
    action();
  } catch (error) {
    showToast(error.message);
  }
}

function afterAction() {
  selectedTileId = null;
  render();
  runBotIfNeeded();
}

function afterPhoneAction() {
  selectedTileId = null;
  render();
  runPhoneBotIfNeeded();
}

function runBotIfNeeded() {
  clearTimeout(aiTimer);
  if (!game || game.status !== "playing" || game.players[game.currentPlayer].isHuman) return;
  render();
  aiTimer = setTimeout(() => {
    safely(() => {
      const playable = getPlayableTiles(game);
      if (playable.length > 0) {
        const tile = [...playable].sort((a, b) => (b.a + b.b) - (a.a + a.b))[0];
        const ends = getPlayableEnds(game, tile);
        const end = ends.right ? "right" : "left";
        game = playTile(game, tile.id, end);
        afterAction();
      } else if (game.stock.length > 0) {
        drawTile(game);
        if (getPlayableTiles(game).length > 0) {
          render();
          runBotIfNeeded();
        } else {
          afterAction();
        }
      } else {
        game = passTurn(game);
        afterAction();
      }
    });
  }, 720);
}

function runPhoneBotIfNeeded() {
  clearTimeout(aiTimer);
  if (!phoneGame || phoneGame.status !== "playing" || phoneGame.players[phoneGame.currentPlayer].isHuman) return;
  render();
  aiTimer = setTimeout(() => {
    safely(() => {
      const move = choosePhoneBotMove(phoneGame, phoneDifficulty);
      if (move) {
        phoneGame = playPhoneTile(phoneGame, move.tile.id, move.direction);
        game = phoneGame;
        afterPhoneAction();
      } else if (phoneGame.stock.length > 0) {
        drawPhoneTile(phoneGame);
        render();
        runPhoneBotIfNeeded();
      } else {
        phoneGame = passPhoneTurn(phoneGame);
        game = phoneGame;
        afterPhoneAction();
      }
    });
  }, 720);
}

function startGame() {
  if (gameMode === "phone365") {
    phoneGame = createPhoneGame(playerCount);
    game = phoneGame;
  } else {
    game = createGame(playerCount);
  }
  selectedTileId = null;
  homeScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  render();
  if (gameMode === "phone365") runPhoneBotIfNeeded();
  else runBotIfNeeded();
}

document.querySelectorAll(".player-option").forEach((button) => {
  button.addEventListener("click", () => {
    playerCount = Number(button.dataset.players);
    document.querySelectorAll(".player-option").forEach((option) => {
      const selected = option === button;
      option.classList.toggle("selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });
  });

  document.querySelectorAll(".mode-option").forEach((button) => {
    button.addEventListener("click", () => {
      gameMode = button.dataset.mode;
      document.querySelectorAll(".mode-option").forEach((option) => {
        const selected = option === button;
        option.classList.toggle("selected", selected);
        option.setAttribute("aria-pressed", String(selected));
      });
      $("#difficulty-options").classList.toggle("hidden", gameMode !== "phone365");
      $(".hero h1").innerHTML = gameMode === "phone365"
        ? "Telefonu aç!<br><span>365-ə çat!</span>"
        : "Bir daş da<br><span>qoy!</span>";
      $(".hero-copy").textContent = gameMode === "phone365"
        ? "Dörd istiqamətdən oyna, açıq ucları 5-in qatına çevir və 365-ə çat."
        : "101-ə ilk çatan ol. Əlini qur, rəqibləri oxu, oyunun dadını çıxar.";
      $(".setup-note").textContent = gameMode === "phone365"
        ? "İnternetsiz oynanır · Hesab 365 xaldadır"
        : "İnternetsiz oynanır · Hesab 101 xal üzərindədir";
    });
  });

  document.querySelectorAll(".difficulty-option").forEach((button) => {
    button.addEventListener("click", () => {
      phoneDifficulty = button.dataset.difficulty;
      document.querySelectorAll(".difficulty-option").forEach((option) => {
        const selected = option === button;
        option.classList.toggle("selected", selected);
        option.setAttribute("aria-pressed", String(selected));
      });
    });
  });
});

$("#start-button").addEventListener("click", startGame);
$("#exit-button").addEventListener("click", () => {
  clearTimeout(aiTimer);
  gameScreen.classList.add("hidden");
  homeScreen.classList.remove("hidden");
});
$("#rules-button").addEventListener("click", () => {
  const heading = rulesDialog.querySelector(".dialog-heading h2");
  const list = rulesDialog.querySelector("ol");
  const note = rulesDialog.querySelector(".rules-note");
  if (gameMode === "phone365") {
    heading.textContent = "Telefon 365 necə oynanır?";
    list.innerHTML = `
      <li>28 daş qarışdırılır. 2 nəfərə 7, 3 və 4 nəfərə 5 daş paylanır.</li>
      <li>Ən böyük qoşa daş telefon kimi açılır və dörd istiqamətə yerləşir.</li>
      <li>Ucların dəyərləri cəmi 5-in qatıdırsa, həmin xal oyunçuya yazılır.</li>
      <li>Hesab 365-ə çatan qalibdir. Tam olaraq 35-ə çatan dərhal oyunu qazanır.</li>
      <li>Raund sonu rəqiblərin əlindəki xallar 5-ə yuvarlaqlaşdırılıb qalibə yazılır.</li>
      <li>Daş qalmayıbsa və gediş mümkün deyilsə, bütün gedişlər bağlı olduğu halda ən az xalı olan qalib olur.</li>`;
    note.textContent = "Bu müstəqil MVP qaydalarıdır: qoşa açılış, açıq ucların 5 qatları, raund sonunda qalan xalların ən yaxına yuvarlaqlaşdırılması və 365 hədəfi istifadə olunur.";
  } else {
    heading.textContent = "101 necə oynanır?";
    list.innerHTML = `
      <li>Hər oyunçuya 7 daş paylanır. Ən böyük qoşa ilə oyun açılır.</li>
      <li>Daşı zəncirin ucundakı eyni rəqəmə calaq et. İstənilən ucdan başlaya bilərsən.</li>
      <li>Uyğun daşın yoxdursa, oynaya bilən daş çıxanadək ehtiyatdan götür.</li>
      <li>Əlini bitirəndə rəqiblərin əlində qalan xallar sənə yazılır. 101-ə çatan qalibdir.</li>
      <li>Heç kim gediş edə bilməyəndə, əlində ən az xal qalan oyunçu əl qalibidir.</li>`;
    note.textContent = "Bəzi məclislərdə qaydalar fərqlənir. Bu versiyada ən böyük qoşa ilə açılış və qalibə rəqiblərin qalan xallarının yazılması tətbiq edilir.";
  }
  rulesDialog.showModal();
});
document.querySelectorAll(".close-dialog").forEach((button) => {
  button.addEventListener("click", () => rulesDialog.close());
});
rulesDialog.addEventListener("click", (event) => {
  if (event.target === rulesDialog) rulesDialog.close();
});
