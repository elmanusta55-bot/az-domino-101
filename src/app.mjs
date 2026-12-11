import {
  createGame,
  drawTile,
  getPlayableEnds,
  getPlayableTiles,
  passTurn,
  playTile,
  startNextRound,
} from "./domino.mjs";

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

function tileMarkup(tile, className = "") {
  return `<span class="tile ${className}" aria-label="${tile.a} və ${tile.b}">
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

function renderScores() {
  $("#score-row").innerHTML = game.players.map((player, index) => `
    <div class="score-card ${index === game.currentPlayer && game.status === "playing" ? "active" : ""}">
      <span class="player-avatar">${player.isHuman ? "SƏN" : "B" + index}</span>
      <span class="player-name">${player.name}</span>
      <strong>${player.score}<small> xal</small></strong>
      <span class="tile-count">${player.isHuman ? `${player.hand.length} daş` : `${player.hand.length} daş qalıb`}</span>
    </div>`).join("");
}

function renderBoard() {
  $("#stock-count").textContent = `Ehtiyat · ${game.stock.length}`;
  $("#domino-chain").innerHTML = game.board.map((tile) => tileMarkup(tile)).join("");
  $("#domino-chain").scrollLeft = $("#domino-chain").scrollWidth;
}

function renderActions() {
  const actions = $("#table-actions");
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

function renderHand() {
  const player = game.players[0];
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

function startGame() {
  game = createGame(playerCount);
  selectedTileId = null;
  homeScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  render();
  runBotIfNeeded();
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
});

$("#start-button").addEventListener("click", startGame);
$("#exit-button").addEventListener("click", () => {
  clearTimeout(aiTimer);
  gameScreen.classList.add("hidden");
  homeScreen.classList.remove("hidden");
});
$("#rules-button").addEventListener("click", () => rulesDialog.showModal());
document.querySelectorAll(".close-dialog").forEach((button) => {
  button.addEventListener("click", () => rulesDialog.close());
});
rulesDialog.addEventListener("click", (event) => {
  if (event.target === rulesDialog) rulesDialog.close();
});
