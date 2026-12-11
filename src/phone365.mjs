export const PHONE_TARGET = 365;
export const PHONE_DEAL = Object.freeze({ 2: 7, 3: 5, 4: 5 });

export function createTileSet() {
  const tiles = [];
  for (let a = 0; a <= 6; a += 1) {
    for (let b = a; b <= 6; b += 1) tiles.push({ id: `${a}-${b}`, a, b });
  }
  return tiles;
}

function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function handPips(hand) {
  return hand.reduce((sum, tile) => sum + tile.a + tile.b, 0);
}

export function roundToFive(value) {
  return Math.round(value / 5) * 5;
}

export function openSum(state) {
  if (!state.opening) return 0;
  return ["north", "east", "south", "west"].reduce(
    (sum, direction) => sum + (state.arms[direction]?.value ?? state.opening.value),
    0,
  );
}

function findOpener(players) {
  let opener = null;
  for (let playerIndex = 0; playerIndex < players.length; playerIndex += 1) {
    for (const tile of players[playerIndex].hand) {
      if (tile.a !== tile.b) continue;
      const score = tile.a;
      if (!opener || score > opener.score) opener = { playerIndex, tile, score };
    }
  }
  if (opener) return opener;
  for (let playerIndex = 0; playerIndex < players.length; playerIndex += 1) {
    for (const tile of players[playerIndex].hand) {
      const score = tile.a + tile.b;
      if (!opener || score > opener.score) opener = { playerIndex, tile, score };
    }
  }
  return opener;
}

export function createPhoneGame(playerCount = 2, random = Math.random, scores = [], roundNumber = 1) {
  if (!Number.isInteger(playerCount) || playerCount < 2 || playerCount > 4) {
    throw new RangeError("Oyunçu sayı 2 ilə 4 arasında olmalıdır.");
  }
  const drawPile = shuffled(createTileSet(), random);
  const deal = PHONE_DEAL[playerCount];
  const players = Array.from({ length: playerCount }, (_, index) => ({
    id: index,
    name: index === 0 ? "Sən" : `Bot ${index}`,
    isHuman: index === 0,
    hand: drawPile.splice(0, deal).sort((left, right) => left.a - right.a || left.b - right.b),
    score: scores[index] ?? 0,
  }));
  const opener = findOpener(players);
  players[opener.playerIndex].hand = players[opener.playerIndex].hand.filter(
    (tile) => tile.id !== opener.tile.id,
  );

  const openingIsDouble = opener.tile.a === opener.tile.b;
  const state = {
    mode: "phone365",
    players,
    stock: drawPile,
    opening: openingIsDouble ? { tile: { ...opener.tile }, value: opener.tile.a } : null,
    arms: { north: null, east: null, south: null, west: null },
    placed: openingIsDouble ? [{ tile: { ...opener.tile }, direction: "center" }] : [],
    currentPlayer: (opener.playerIndex + 1) % playerCount,
    openingPlayer: opener.playerIndex,
    roundNumber,
    roundPoints: 0,
    lastMovePoints: 0,
    status: "playing",
    roundWinner: null,
    matchWinner: null,
    target: PHONE_TARGET,
  };
  if (!openingIsDouble) state.placed.push({ tile: { ...opener.tile }, direction: "east" });
  return state;
}

export function getOpenArms(state) {
  if (state.opening) {
    return ["north", "east", "south", "west"]
      .filter((direction) => state.arms[direction] === null)
      .concat(["north", "east", "south", "west"].filter((direction) => state.arms[direction] !== null))
      .map((direction) => ({
        direction,
        value: state.arms[direction]?.value ?? state.opening.value,
      }));
  }
  const placement = state.placed[0]?.tile;
  if (!placement) return [];
  return [
    { direction: "west", value: placement.a },
    { direction: "east", value: placement.b },
  ];
}

export function getPlayableMoves(state, playerIndex = state.currentPlayer) {
  if (state.status !== "playing") return [];
  const arms = getOpenArms(state);
  const moves = [];
  for (const tile of state.players[playerIndex].hand) {
    for (const arm of arms) {
      if (tile.a === arm.value || tile.b === arm.value) moves.push({ tile, direction: arm.direction });
    }
  }
  return moves;
}

export function scoreOpenArms(state) {
  const sum = openSum(state);
  if (sum > 0 && sum % 5 === 0) return { points: sum, instantWin: false };
  return { points: 0, instantWin: false };
}

export function playPhoneTile(state, tileId, direction) {
  if (state.status !== "playing") throw new Error("Bu əl artıq bitib.");
  const player = state.players[state.currentPlayer];
  const tileIndex = player.hand.findIndex((tile) => tile.id === tileId);
  if (tileIndex < 0) throw new Error("Bu daş sənin əlində deyil.");
  const tile = player.hand[tileIndex];
  const arm = getOpenArms(state).find((item) => item.direction === direction);
  if (!arm) throw new Error("Bu istiqamət açıq deyil.");
  if (tile.a !== arm.value && tile.b !== arm.value) throw new Error("Daş bu uca uyğun gəlmir.");

  const placed = { ...tile };
  if (placed.a === arm.value && placed.b !== arm.value) {
    [placed.a, placed.b] = [placed.b, placed.a];
  }
  state.placed.push({ tile: placed, direction });
  if (state.opening && state.arms[direction] === null) {
    state.arms[direction] = { tile: placed, value: placed.a };
  }
  player.hand.splice(tileIndex, 1);
  state.lastPlacedId = tile.id;

  const moveScore = scoreOpenArms(state);
  state.lastMovePoints = moveScore.points;
  if (moveScore.points > 0) player.score += moveScore.points;

  if (player.score === 35) {
    state.roundPoints = moveScore.points;
    state.roundWinner = player.id;
    state.matchWinner = player.id;
    state.status = "matchOver";
    return state;
  }
  if (player.score >= state.target) {
    state.roundPoints = moveScore.points;
    state.roundWinner = player.id;
    state.matchWinner = player.id;
    state.status = "matchOver";
    return state;
  }
  if (player.hand.length === 0) {
    const remaining = state.players.reduce((sum, opponent, index) => (
      index === player.id ? sum : sum + roundToFive(handPips(opponent.hand))
    ), 0);
    player.score += remaining;
    state.roundPoints = remaining;
    state.roundWinner = player.id;
    state.matchWinner = player.score >= state.target ? player.id : null;
    state.status = state.matchWinner === null ? "roundOver" : "matchOver";
    return state;
  }
  state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  return state;
}

export function drawPhoneTile(state) {
  if (state.status !== "playing") throw new Error("Bu əl bitib.");
  if (getPlayableMoves(state).length > 0) throw new Error("Əvvəl oynaya bilən daşını qoşa bilərsən.");
  if (state.stock.length === 0) throw new Error("Ehtiyatda daş qalmayıb.");
  const tile = state.stock.pop();
  state.players[state.currentPlayer].hand.push(tile);
  state.players[state.currentPlayer].hand.sort((left, right) => left.a - right.a || left.b - right.b);
  return tile;
}

export function passPhoneTurn(state) {
  if (state.status !== "playing") throw new Error("Bu əl bitib.");
  if (state.stock.length > 0) throw new Error("Əvvəl ehtiyatdan daş götür.");
  if (getPlayableMoves(state).length > 0) throw new Error("Oynaya bilən daşın var.");

  const allBlocked = state.players.every((_, index) => getPlayableMoves(state, index).length === 0);
  if (allBlocked) {
    const winner = state.players.reduce((best, player) => {
      const pips = handPips(player.hand);
      return pips < best.pips ? { id: player.id, pips } : best;
    }, { id: 0, pips: Infinity });
    const winnerPlayer = state.players[winner.id];
    const remaining = state.players.reduce((sum, opponent, index) => (
      index === winner.id ? sum : sum + roundToFive(handPips(opponent.hand))
    ), 0);
    winnerPlayer.score += remaining;
    state.roundPoints = remaining;
    state.roundWinner = winner.id;
    state.matchWinner = winnerPlayer.score >= state.target ? winner.id : null;
    state.status = state.matchWinner === null ? "roundOver" : "matchOver";
    return state;
  }
  state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  return state;
}

export function startNextPhoneRound(state, random = Math.random) {
  if (state.status !== "roundOver") throw new Error("Yeni əl yalnız əl bitdikdən sonra başlaya bilər.");
  return createPhoneGame(
    state.players.length,
    random,
    state.players.map((player) => player.score),
    state.roundNumber + 1,
  );
}

export function choosePhoneBotMove(state, difficulty = "orta") {
  const moves = getPlayableMoves(state);
  if (moves.length === 0) return null;
  const ranked = moves.map((move) => {
    const copy = structuredClone(state);
    const result = playPhoneTile(copy, move.tile.id, move.direction);
    let score = result.lastMovePoints + move.tile.a + move.tile.b;
    if (difficulty === "çətin") {
      score += move.tile.a === move.tile.b ? 8 : 0;
      score += 365 - copy.players[state.currentPlayer].score;
      if (copy.status === "matchOver") score += 1000;
    } else if (difficulty === "asan") {
      score = move.tile.a + move.tile.b + (Math.random() * 20);
    }
    return { move, score };
  });
  ranked.sort((left, right) => right.score - left.score);
  if (difficulty === "asan") return ranked[Math.floor(Math.random() * Math.min(3, ranked.length))]?.move ?? ranked[0].move;
  if (difficulty === "orta" && ranked.length > 1 && Math.random() < 0.18) return ranked[1].move;
  return ranked[0].move;
}
