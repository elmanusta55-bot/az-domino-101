import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createTileSet,
  drawTile,
  getPlayableEnds,
  getPlayableTiles,
  passTurn,
  playTile,
} from "../src/domino.mjs";

test("creates a 28-tile double-six set with unique tiles", () => {
  const tiles = createTileSet();
  assert.equal(tiles.length, 28);
  assert.equal(new Set(tiles.map((tile) => tile.id)).size, 28);
  assert.ok(tiles.some((tile) => tile.a === 6 && tile.b === 6));
});

test("deals seven tiles and opens with the highest double", () => {
  const game = createGame(4, () => 0.5);
  assert.equal(game.players.length, 4);
  assert.equal(game.players.reduce((sum, player) => sum + player.hand.length, 0), 27);
  assert.ok(game.players.every((player) => player.hand.length === 6 || player.hand.length === 7));
  assert.equal(game.stock.length, 0);
  assert.equal(game.board.length, 1);
  assert.equal(game.board[0].a, game.board[0].b);
  assert.equal(game.board[0].a, 6);
});

test("plays a tile onto the right end with the matching value facing inward", () => {
  const game = createGame(2, () => 0.5);
  const rightValue = game.board.at(-1).b;
  const tile = game.players[game.currentPlayer].hand.find(
    (candidate) => candidate.a === rightValue || candidate.b === rightValue,
  );
  assert.ok(tile);
  const oldCount = game.players[game.currentPlayer].hand.length;
  playTile(game, tile.id, "right");
  assert.equal(game.board.at(-1).a, rightValue);
  assert.equal(game.players[(game.currentPlayer + 1) % 2].hand.length, oldCount - 1);
});

test("rejects a mismatched end and only draws when no tile is playable", () => {
  const game = createGame(2, () => 0.42);
  const player = game.players[game.currentPlayer];
  const unplayable = player.hand.find((tile) => {
    const ends = getPlayableEnds(game, tile);
    return !ends.left && !ends.right;
  });
  if (unplayable) assert.throws(() => playTile(game, unplayable.id, "left"), /uyğun gəlmir/i);

  if (getPlayableTiles(game).length === 0 && game.stock.length > 0) {
    const before = player.hand.length;
    drawTile(game);
    assert.equal(player.hand.length, before + 1);
  } else if (getPlayableTiles(game).length > 0) {
    assert.throws(() => drawTile(game), /oynaya bilən/i);
  }
});

test("passes only when stock and legal moves are exhausted", () => {
  const game = createGame(4, () => 0.5);
  if (getPlayableTiles(game).length > 0) {
    assert.throws(() => passTurn(game), /oynaya bilən daşın var/i);
  } else {
    const finished = passTurn(game);
    assert.ok(["playing", "roundOver"].includes(finished.status));
  }
});

test("awards the opponents' remaining pips and ends the match at 101", () => {
  const game = createGame(2, () => 0.5);
  game.players[0].hand = [{ id: "0-1", a: 0, b: 1 }];
  game.players[1].hand = [{ id: "1-2", a: 1, b: 2 }];
  game.currentPlayer = 0;
  game.board = [{ id: "0-0", a: 0, b: 0 }];
  game.players[0].score = 98;
  game.teamScores = [98, 0];

  playTile(game, "0-1", "right");

  assert.equal(game.roundPoints, 3);
  assert.equal(game.players[0].score, 101);
  assert.equal(game.status, "matchOver");
  assert.equal(game.matchWinner, 0);
});

test("the lowest-pip player wins a blocked hand", () => {
  const game = createGame(2, () => 0.5);
  game.players[0].hand = [{ id: "1-2", a: 1, b: 2 }];
  game.players[1].hand = [{ id: "3-4", a: 3, b: 4 }];
  game.currentPlayer = 0;
  game.board = [{ id: "0-0", a: 0, b: 0 }];
  game.stock = [];

  passTurn(game);

  assert.equal(game.status, "roundOver");
  assert.equal(game.roundWinner, 0);
  assert.equal(game.roundPoints, 7);
});

test("four-player 2v2 scores only opposing hands toward the shared team total", () => {
  const game = createGame(4, () => 0.5);
  game.players[0].hand = [{ id: "0-1", a: 0, b: 1 }];
  game.players[1].hand = [{ id: "1-1", a: 1, b: 1 }];
  game.players[2].hand = [{ id: "6-6", a: 6, b: 6 }];
  game.players[3].hand = [{ id: "0-2", a: 0, b: 2 }];
  game.players[0].score = 97;
  game.teamScores = [97, 0];
  game.currentPlayer = 0;
  game.board = [{ id: "0-0", a: 0, b: 0 }];

  playTile(game, "0-1", "right");

  assert.equal(game.roundPoints, 4);
  assert.equal(game.players[0].score, 101);
  assert.equal(game.teamScores[0], 101);
  assert.equal(game.matchWinner, 0);
});
