export const PHONE_TARGET = 365;
export const PHONE_DEAL = Object.freeze({ 2: 7, 3: 5, 4: 5 });

const OPENING_PRIORITY = [
  "2-3",
  "1-1",
  "2-2",
  "3-3",
  "4-4",
  "5-5",
  "6-6",
];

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

export function findPhoneOpener(players, stock = []) {
  for (const id of OPENING_PRIORITY) {
    for (let playerIndex = 0; playerIndex < players.length; playerIndex += 1) {
      const tile = players[playerIndex].hand.find((candidate) => candidate.id === id);
      if (tile) return { playerIndex, tile, source: "hand" };
    }
  }
  for (const id of OPENING_PRIORITY) {
    const tile = stock.find((candidate) => candidate.id === id);
    if (tile) return { playerIndex: 0, tile, source: "stock" };
  }
  throw new Error("Açılış üçün 2|3 və ya 1|1–6|6 daşı tapılmadı.");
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
    team: playerCount === 4 ? index % 2 : index,
    hand: drawPile.splice(0, deal).sort((left, right) => left.a - right.a || left.b - right.b),
    score: scores[index] ?? 0,
  }));
  const opener = findPhoneOpener(players, drawPile);
  if (opener.source === "hand") {
    players[opener.playerIndex].hand = players[opener.playerIndex].hand.filter(
      (tile) => tile.id !== opener.tile.id,
    );
  } else {
    drawPile.splice(drawPile.findIndex((tile) => tile.id === opener.tile.id), 1);
  }

  const state = {
    mode: "phone365",
    players,
    teamScores: playerCount === 4
      ? [players[0].score + players[2].score, players[1].score + players[3].score]
      : players.map((player) => player.score),
    stock: drawPile,
    placed: [{ tile: { ...opener.tile } }],
    currentPlayer: (opener.playerIndex + 1) % playerCount,
    openingPlayer: opener.playerIndex,
    openingSource: opener.source,
    roundNumber,
    roundPoints: 0,
    lastMovePoints: 0,
    status: "playing",
    roundWinner: null,
    matchWinner: null,
    target: PHONE_TARGET,
  };
  const openingScore = scoreOpenEnds(state);
  state.lastPlacedId = opener.tile.id;
  state.lastMovePoints = openingScore.points;
  if (openingScore.points > 0) {
    players[opener.playerIndex].score += openingScore.points;
    state.teamScores[players[opener.playerIndex].team] += openingScore.points;
  }
  const openingTeamScore = state.teamScores[players[opener.playerIndex].team];
  if (openingTeamScore === 35 || openingTeamScore >= PHONE_TARGET) {
    state.roundPoints = openingScore.points;
    state.roundWinner = opener.playerIndex;
    state.matchWinner = opener.playerIndex;
    state.status = "matchOver";
  }
  return state;
}

export function getOpenEnds(state) {
  if (state.placed.length === 0) return null;
  return {
    left: state.placed[0].tile.a,
    right: state.placed.at(-1).tile.b,
  };
}

export function openSum(state) {
  const ends = getOpenEnds(state);
  return ends ? ends.left + ends.right : 0;
}

export function getPlayableMoves(state, playerIndex = state.currentPlayer) {
  if (state.status !== "playing") return [];
  const ends = getOpenEnds(state);
  if (!ends) return [];
  const moves = [];
  for (const tile of state.players[playerIndex].hand) {
    if (tile.a === ends.left || tile.b === ends.left) moves.push({ tile, end: "left" });
    if (tile.a === ends.right || tile.b === ends.right) moves.push({ tile, end: "right" });
  }
  return moves;
}

export function scoreOpenEnds(state) {
  const sum = openSum(state);
  if (sum > 0 && sum % 5 === 0) return { points: sum, instantWin: false };
  return { points: 0, instantWin: false };
}

export function playPhoneTile(state, tileId, end) {
  if (state.status !== "playing") throw new Error("Bu əl bitib.");
  if (end !== "left" && end !== "right") throw new Error("Daşın qoşulacağı uc seçilməlidir.");
  const player = state.players[state.currentPlayer];
  const tileIndex = player.hand.findIndex((tile) => tile.id === tileId);
  if (tileIndex < 0) throw new Error("Bu daş sənin əlində deyil.");
  const tile = player.hand[tileIndex];
  const ends = getOpenEnds(state);
  const match = end === "left" ? ends.left : ends.right;
  if (tile.a !== match && tile.b !== match) throw new Error("Daş bu uca uyğun gəlmir.");

  const placed = { ...tile };
  if (end === "left") {
    if (placed.a === match && placed.b !== match) [placed.a, placed.b] = [placed.b, placed.a];
    state.placed.unshift({ tile: placed });
  } else {
    if (placed.b === match && placed.a !== match) [placed.a, placed.b] = [placed.b, placed.a];
    state.placed.push({ tile: placed });
  }
  player.hand.splice(tileIndex, 1);
  state.lastPlacedId = tile.id;

  const moveScore = scoreOpenEnds(state);
  state.lastMovePoints = moveScore.points;
  if (moveScore.points > 0) {
    player.score += moveScore.points;
    state.teamScores[player.team] += moveScore.points;
  }

  if (state.teamScores[player.team] === 35) {
    state.roundPoints = moveScore.points;
    state.roundWinner = player.id;
    state.matchWinner = player.id;
    state.status = "matchOver";
    return state;
  }
  if (state.teamScores[player.team] >= state.target) {
    state.roundPoints = moveScore.points;
    state.roundWinner = player.id;
    state.matchWinner = player.id;
    state.status = "matchOver";
    return state;
  }
  if (player.hand.length === 0) {
    const remaining = state.players.reduce((sum, opponent, index) => (
      opponent.team === player.team ? sum : sum + roundToFive(handPips(opponent.hand))
    ), 0);
    player.score += remaining;
    state.teamScores[player.team] += remaining;
    state.roundPoints = remaining;
    state.roundWinner = player.id;
    state.matchWinner = state.teamScores[player.team] >= state.target ? player.id : null;
    state.status = state.matchWinner === null ? "roundOver" : "matchOver";
    return state;
  }
  state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  return state;
}

export function drawPhoneTile(state) {
  if (state.status !== "playing") throw new Error("Bu əl bitib.");
  if (getPlayableMoves(state).length > 0) throw new Error("Əvvəl oynaya bilən daşını qoşa bilərsən.");
  if (state.stock.length === 0) throw new Error("Bazarda daş qalmayıb.");
  const tile = state.stock.pop();
  state.players[state.currentPlayer].hand.push(tile);
  state.players[state.currentPlayer].hand.sort((left, right) => left.a - right.a || left.b - right.b);
  return tile;
}

export function passPhoneTurn(state) {
  if (state.status !== "playing") throw new Error("Bu əl bitib.");
  if (state.stock.length > 0) throw new Error("Əvvəl bazardan daş götür.");
  if (getPlayableMoves(state).length > 0) throw new Error("Oynaya bilən daşın var.");

  const allBlocked = state.players.every((_, index) => getPlayableMoves(state, index).length === 0);
  if (allBlocked) {
    const teamPips = state.teamScores.map((_, team) => state.players
      .filter((player) => player.team === team)
      .reduce((sum, player) => sum + handPips(player.hand), 0));
    const winningTeam = teamPips.indexOf(Math.min(...teamPips));
    const winnerPlayer = state.players.find((player) => player.team === winningTeam);
    const winner = { id: winnerPlayer.id };
    const remaining = state.players.reduce((sum, opponent, index) => (
      opponent.team === winnerPlayer.team ? sum : sum + roundToFive(handPips(opponent.hand))
    ), 0);
    winnerPlayer.score += remaining;
    state.teamScores[winnerPlayer.team] += remaining;
    state.roundPoints = remaining;
    state.roundWinner = winner.id;
    state.matchWinner = state.teamScores[winnerPlayer.team] >= state.target ? winner.id : null;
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
    const result = playPhoneTile(copy, move.tile.id, move.end);
    let score = result.lastMovePoints + move.tile.a + move.tile.b;
    if (difficulty === "çətin") {
      score += move.tile.a === move.tile.b ? 8 : 0;
      score += PHONE_TARGET - copy.players[state.currentPlayer].score;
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
