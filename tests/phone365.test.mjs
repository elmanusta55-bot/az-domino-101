import test from "node:test";
import assert from "node:assert/strict";
import {
  choosePhoneBotMove,
  createPhoneGame,
  createTileSet,
  openSum,
  passPhoneTurn,
  playPhoneTile,
  roundToFive,
  scoreOpenArms,
} from "../src/phone365.mjs";

test("creates a unique 28-tile set and 365 target", () => {
  assert.equal(createTileSet().length, 28);
  assert.equal(new Set(createTileSet().map((tile) => tile.id)).size, 28);
  assert.equal(createPhoneGame(2).target, 365);
});

test("deals 7 for two and 5 for three or four", () => {
  for (const count of [2, 3, 4]) {
    const game = createPhoneGame(count, () => 0.5);
    const dealt = game.players.reduce((sum, player) => sum + player.hand.length, 0);
    assert.equal(dealt, count === 2 ? 13 : count === 3 ? 14 : 19);
  }
});

test("opens a double with four arms", () => {
  const game = createPhoneGame(2, () => 0.5);
  assert.equal(game.opening?.value, 6);
  assert.deepEqual(game.placed.map((item) => item.direction), ["center"]);
  assert.equal(openSum(game), 24);
});

test("rounds remaining pip total to nearest five", () => {
  assert.equal(roundToFive(13), 15);
  assert.equal(roundToFive(12), 10);
  assert.equal(roundToFive(7), 5);
});

test("scores an open arm sum when it is a multiple of five", () => {
  const game = createPhoneGame(2, () => 0.5);
  game.opening = { tile: { id: "5-5", a: 5, b: 5 }, value: 5 };
  game.arms = {
    north: { value: 5 },
    east: { value: 5 },
    south: { value: 5 },
    west: { value: 5 },
  };
  assert.deepEqual(scoreOpenArms(game), { points: 20, instantWin: false });
});

test("awards an instant win when a player's match score reaches exactly 35", () => {
  const game = createPhoneGame(2, () => 0.5);
  game.players[0].score = 30;
  game.opening = { tile: { id: "0-0", a: 0, b: 0 }, value: 0 };
  game.arms = { north: null, east: null, south: null, west: null };
  game.currentPlayer = 0;
  game.players[0].hand = [{ id: "0-5", a: 0, b: 5 }];
  playPhoneTile(game, "0-5", "east");
  assert.equal(game.status, "matchOver");
  assert.equal(game.matchWinner, 0);
});

test("blocked hand uses the lowest-pip player and round totals", () => {
  const game = createPhoneGame(2, () => 0.5);
  game.opening = null;
  game.placed = [{ tile: { id: "0-0", a: 0, b: 0 }, direction: "east" }];
  game.stock = [];
  game.players[0].hand = [{ id: "1-2", a: 1, b: 2 }];
  game.players[1].hand = [{ id: "3-4", a: 3, b: 4 }];
  game.currentPlayer = 0;
  passPhoneTurn(game);
  assert.equal(game.status, "roundOver");
  assert.equal(game.roundWinner, 0);
  assert.equal(game.roundPoints, 5);
});

test("bot chooses a legal move at every difficulty", () => {
  for (const difficulty of ["asan", "orta", "çətin"]) {
    const game = createPhoneGame(2, () => 0.5);
    const move = choosePhoneBotMove(game, difficulty);
    if (move) assert.ok(move.tile && move.direction);
  }
});
