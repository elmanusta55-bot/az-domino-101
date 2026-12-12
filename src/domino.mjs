export const TARGET_SCORE = 101;
export const HAND_SIZE = 7;

export function createTileSet() {
  const tiles = [];
  for (let a = 0; a <= 6; a += 1) {
    for (let b = a; b <= 6; b += 1) {
      tiles.push({ id: `${a}-${b}`, a, b });
    }
  }
  return tiles;
}

function shuffled(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function openingTile(players) {
  let best = null;
  for (let playerIndex = 0; playerIndex < players.length; playerIndex += 1) {
    for (const tile of players[playerIndex].hand) {
      const priority = tile.a === tile.b ? 100 + tile.a : tile.a + tile.b;
      if (!best || priority > best.priority) {
        best = { playerIndex, tile, priority };
      }
    }
  }
  return best;
}

export function createGame(playerCount = 2, random = Math.random, scores = [], roundNumber = 1) {
  if (!Number.isInteger(playerCount) || playerCount < 2 || playerCount > 4) {
    throw new RangeError("Oyunçu sayı 2 ilə 4 arasında olmalıdır.");
  }

  const drawPile = shuffled(createTileSet(), random);
  const players = Array.from({ length: playerCount }, (_, index) => ({
    id: index,
    name: index === 0 ? "Sən" : `Bot ${index}`,
    isHuman: index === 0,
    team: playerCount === 4 ? index % 2 : index,
    hand: drawPile.splice(0, HAND_SIZE).sort((left, right) => left.a - right.a || left.b - right.b),
    score: scores[index] ?? 0,
  }));
  const opener = openingTile(players);
  players[opener.playerIndex].hand = players[opener.playerIndex].hand.filter(
    (tile) => tile.id !== opener.tile.id,
  );
  const firstTile = { ...opener.tile };

  return {
    players,
    teamScores: playerCount === 4
      ? [players[0].score + players[2].score, players[1].score + players[3].score]
      : players.map((player) => player.score),
    stock: drawPile,
    board: [firstTile],
    currentPlayer: (opener.playerIndex + 1) % playerCount,
    openingPlayer: opener.playerIndex,
    roundNumber,
    roundPoints: 0,
    status: "playing",
    roundWinner: null,
    matchWinner: null,
    target: TARGET_SCORE,
  };
}

export function getPlayableEnds(state, tile) {
  if (state.board.length === 0) return { left: true, right: true };
  const leftValue = state.board[0].a;
  const rightValue = state.board.at(-1).b;
  return {
    left: tile.a === leftValue || tile.b === leftValue,
    right: tile.a === rightValue || tile.b === rightValue,
  };
}

export function getPlayableTiles(state, playerIndex = state.currentPlayer) {
  if (state.status !== "playing") return [];
  return state.players[playerIndex].hand.filter((tile) => {
    const ends = getPlayableEnds(state, tile);
    return ends.left || ends.right;
  });
}

function completeTurn(state) {
  state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  return state;
}

function finishRound(state, winnerIndex) {
  const winner = state.players[winnerIndex];
  const points = state.players.reduce((sum, player) => (
    player.team === winner.team ? sum : sum + player.hand.reduce((handSum, tile) => handSum + tile.a + tile.b, 0)
  ), 0);
  winner.score += points;
  state.teamScores[winner.team] += points;
  state.roundPoints = points;
  state.roundWinner = winnerIndex;
  state.matchWinner = state.teamScores[winner.team] >= state.target ? winnerIndex : null;
  state.status = state.matchWinner === null ? "roundOver" : "matchOver";
  return state;
}

export function playTile(state, tileId, end) {
  if (state.status !== "playing") throw new Error("Bu əl artıq bitib.");
  if (end !== "left" && end !== "right") throw new Error("Daşın qoşulacağı uc seçilməlidir.");
  const player = state.players[state.currentPlayer];
  const tileIndex = player.hand.findIndex((tile) => tile.id === tileId);
  if (tileIndex < 0) throw new Error("Bu daş sənin əlində deyil.");
  const tile = player.hand[tileIndex];
  const ends = getPlayableEnds(state, tile);
  if (!ends[end]) throw new Error("Bu daş seçilmiş uca uyğun gəlmir.");

  const placed = { ...tile };
  if (end === "left") {
    if (placed.a === state.board[0].a) [placed.a, placed.b] = [placed.b, placed.a];
    state.board.unshift(placed);
  } else {
    if (placed.b === state.board.at(-1).b) [placed.a, placed.b] = [placed.b, placed.a];
    state.board.push(placed);
  }
  player.hand.splice(tileIndex, 1);
  state.lastPlacedId = tile.id;

  if (player.hand.length === 0) return finishRound(state, player.id);
  return completeTurn(state);
}

export function drawTile(state) {
  if (state.status !== "playing") throw new Error("Bu əl artıq bitib.");
  if (getPlayableTiles(state).length > 0) throw new Error("Əvvəl oynaya bilən daşını yoxla.");
  if (state.stock.length === 0) throw new Error("Ehtiyatda daş qalmayıb.");
  const tile = state.stock.pop();
  state.players[state.currentPlayer].hand.push(tile);
  state.players[state.currentPlayer].hand.sort((left, right) => left.a - right.a || left.b - right.b);
  return tile;
}

export function passTurn(state) {
  if (state.status !== "playing") throw new Error("Bu əl artıq bitib.");
  if (state.stock.length > 0) throw new Error("Əvvəl ehtiyatdan daş götür.");
  if (getPlayableTiles(state).length > 0) throw new Error("Oynaya bilən daşın var.");

  const nextPlayer = (state.currentPlayer + 1) % state.players.length;
  const everyoneBlocked = state.players.every((_, index) => getPlayableTiles(state, index).length === 0);
  if (everyoneBlocked) {
    const teamPips = state.teamScores.map((_, team) => state.players
      .filter((player) => player.team === team)
      .reduce((sum, player) => sum + player.hand.reduce((handSum, tile) => handSum + tile.a + tile.b, 0), 0));
    const winningTeam = teamPips.indexOf(Math.min(...teamPips));
    const winner = state.players.find((player) => player.team === winningTeam);
    return finishRound(state, winner.id);
  }

  state.currentPlayer = nextPlayer;
  return state;
}

export function startNextRound(state, random = Math.random) {
  if (state.status !== "roundOver") throw new Error("Yeni əl yalnız əl bitdikdən sonra başlaya bilər.");
  return createGame(
    state.players.length,
    random,
    state.players.map((player) => player.score),
    state.roundNumber + 1,
  );
}
