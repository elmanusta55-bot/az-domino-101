import test from "node:test";
import assert from "node:assert/strict";
import {
  choosePhoneBotMove,
  createPhoneGame,
  createTileSet,
  drawPhoneTile,
  findPhoneOpener,
  getOpenEnds,
  getPlayableMoves,
  openSum,
  passPhoneTurn,
  playPhoneTile,
  roundToFive,
  scoreOpenEnds,
} from "../src/phone365.mjs";

function stateWith(board, hands, currentPlayer = 0) {
  return {
    mode: "phone365",
    players: hands.map((hand, id) => ({
      id,
      name: id === 0 ? "Sən" : `Bot ${id}`,
      isHuman: id === 0,
      team: hands.length === 4 ? id % 2 : id,
      hand,
      score: 0,
    })),
    teamScores: hands.length === 4 ? [0, 0] : hands.map(() => 0),
    stock: [],
    placed: board.map((tile) => ({ tile })),
    currentPlayer,
    roundNumber: 1,
    roundPoints: 0,
    lastMovePoints: 0,
    status: "playing",
    roundWinner: null,
    matchWinner: null,
    target: 365,
  };
}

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
    assert.ok(["2-3", "1-1", "2-2", "3-3", "4-4", "5-5", "6-6"].includes(game.placed[0].tile.id));
  }
});

test("starts with 2|3 before considering doubles", () => {
  const players = [
    { hand: [{ id: "6-6", a: 6, b: 6 }] },
    { hand: [{ id: "2-3", a: 2, b: 3 }, { id: "1-1", a: 1, b: 1 }] },
  ];
  assert.equal(findPhoneOpener(players).tile.id, "2-3");
});

test("scores the 2|3 opening as five points", () => {
  let seed = 2;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const game = createPhoneGame(2, random);
  assert.equal(game.placed[0].tile.id, "2-3");
  assert.equal(game.players[game.openingPlayer].score, 5);
  assert.equal(game.lastMovePoints, 5);
});

test("falls back through doubles in ascending order", () => {
  const players = [
    { hand: [{ id: "2-2", a: 2, b: 2 }, { id: "1-1", a: 1, b: 1 }] },
    { hand: [{ id: "3-3", a: 3, b: 3 }] },
  ];
  assert.equal(findPhoneOpener(players).tile.id, "1-1");
});

test("finds the preferred opening tile in the bazaar when no hand has one", () => {
  const players = [{ hand: [{ id: "0-6", a: 0, b: 6 }] }, { hand: [] }];
  const result = findPhoneOpener(players, [
    { id: "6-6", a: 6, b: 6 },
    { id: "2-3", a: 2, b: 3 },
  ]);
  assert.equal(result.tile.id, "2-3");
  assert.equal(result.playerIndex, 0);
  assert.equal(result.source, "stock");
});

test("open ends are the left and right ends of one ordinary chain", () => {
  const state = stateWith([
    { id: "1-4", a: 1, b: 4 },
    { id: "4-6", a: 4, b: 6 },
  ], [[], []]);
  assert.deepEqual(getOpenEnds(state), { left: 1, right: 6 });
  assert.equal(openSum(state), 7);
});

test("plays onto the left end with the matching half facing the chain", () => {
  const state = stateWith(
    [{ id: "2-4", a: 2, b: 4 }],
    [[{ id: "1-2", a: 1, b: 2 }], []],
  );
  playPhoneTile(state, "1-2", "left");
  assert.deepEqual(state.placed.map(({ tile }) => tile.id), ["1-2", "2-4"]);
  assert.deepEqual(getOpenEnds(state), { left: 1, right: 4 });
});

test("plays onto the right end with the matching half facing the chain", () => {
  const state = stateWith(
    [{ id: "2-4", a: 2, b: 4 }],
    [[{ id: "4-6", a: 4, b: 6 }], []],
  );
  playPhoneTile(state, "4-6", "right");
  assert.deepEqual(state.placed.map(({ tile }) => tile.id), ["2-4", "4-6"]);
  assert.deepEqual(getOpenEnds(state), { left: 2, right: 6 });
});

test("rejects a mismatched endpoint", () => {
  const state = stateWith(
    [{ id: "2-4", a: 2, b: 4 }],
    [[{ id: "1-6", a: 1, b: 6 }], []],
  );
  assert.throws(() => playPhoneTile(state, "1-6", "right"), /uyğun gəlmir/i);
});

test("draws one bazaar tile at a time until a legal choice appears", () => {
  const state = stateWith(
    [{ id: "5-6", a: 5, b: 6 }],
    [[{ id: "0-1", a: 0, b: 1 }], []],
  );
  state.stock = [
    { id: "2-2", a: 2, b: 2 },
    { id: "3-5", a: 3, b: 5 },
  ];
  assert.equal(drawPhoneTile(state).id, "3-5");
  assert.equal(getPlayableMoves(state).some((move) => move.tile.id === "3-5"), true);
  assert.throws(() => drawPhoneTile(state), /oynaya bilən daşını qoşa bilərsən/i);
});

test("scores a two-end total when it is a multiple of five", () => {
  const state = stateWith(
    [{ id: "1-4", a: 1, b: 4 }],
    [[{ id: "1-6", a: 1, b: 6 }], []],
  );
  playPhoneTile(state, "1-6", "left");
  assert.deepEqual(scoreOpenEnds(state), { points: 10, instantWin: false });
  assert.equal(state.players[0].score, 10);
});

test("reaching exactly 35 is an instant win", () => {
  const state = stateWith(
    [{ id: "1-4", a: 1, b: 4 }],
    [[{ id: "1-6", a: 1, b: 6 }], []],
  );
  state.players[0].score = 25;
  state.teamScores = [25, 0];
  playPhoneTile(state, "1-6", "left");
  assert.equal(state.status, "matchOver");
  assert.equal(state.matchWinner, 0);
  assert.equal(state.players[0].score, 35);
});

test("four-player 2v2 play shares match points with the teammate", () => {
  const state = stateWith(
    [{ id: "1-4", a: 1, b: 4 }],
    [
      [{ id: "1-6", a: 1, b: 6 }],
      [],
      [],
      [],
    ],
  );
  state.players.forEach((player) => { player.team = player.id % 2; });
  state.teamScores = [0, 0];
  state.players[0].score = 20;
  state.players[2].score = 5;
  state.teamScores = [25, 0];
  playPhoneTile(state, "1-6", "left");
  assert.equal(state.players[0].score, 30);
  assert.equal(state.teamScores[0], 35);
  assert.equal(state.status, "matchOver");
});

test("rounds remaining pip total to nearest five", () => {
  assert.equal(roundToFive(13), 15);
  assert.equal(roundToFive(12), 10);
  assert.equal(roundToFive(7), 5);
});

test("blocked hand uses the lowest-pip player and round totals", () => {
  const state = stateWith(
    [{ id: "0-0", a: 0, b: 0 }],
    [
      [{ id: "1-2", a: 1, b: 2 }],
      [{ id: "3-4", a: 3, b: 4 }],
    ],
  );
  passPhoneTurn(state);
  assert.equal(state.status, "roundOver");
  assert.equal(state.roundWinner, 0);
  assert.equal(state.roundPoints, 5);
});

test("bot chooses an endpoint and a legal tile at every difficulty", () => {
  for (const difficulty of ["asan", "orta", "çətin"]) {
    const state = stateWith(
      [{ id: "1-4", a: 1, b: 4 }],
      [[{ id: "1-2", a: 1, b: 2 }], []],
    );
    const move = choosePhoneBotMove(state, difficulty);
    assert.equal(move.tile.id, "1-2");
    assert.equal(move.end, "left");
  }
});
