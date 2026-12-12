import test from "node:test";
import assert from "node:assert/strict";
import { calculateSnakeLayout } from "../src/layout.mjs";

function overlaps(a, b) {
  const aw = a.width;
  const ah = a.height;
  const bw = b.width;
  const bh = b.height;
  return (
    Math.abs(a.x - b.x) < (aw + bw) / 2 - 2 &&
    Math.abs(a.y - b.y) < (ah + bh) / 2 - 2
  );
}

for (const count of [5, 10, 15, 20, 25, 28]) {
  test(`snake layout keeps ${count} dominoes separated and inside the board`, () => {
    const layout = calculateSnakeLayout(count, 720, 400);
    assert.equal(layout.positions.length, count);
    for (let left = 0; left < layout.positions.length; left += 1) {
      for (let right = left + 1; right < layout.positions.length; right += 1) {
        assert.equal(overlaps(layout.positions[left], layout.positions[right]), false);
      }
    }
    for (const position of layout.positions) {
      assert.ok(position.x - position.width / 2 >= 0);
      assert.ok(position.y - position.height / 2 >= 0);
      assert.ok(position.x + position.width / 2 <= 720);
      assert.ok(position.y + position.height / 2 <= 400);
    }
  });
}

test("layout turns into a 90-degree serpentine for long chains", () => {
  const layout = calculateSnakeLayout(28, 720, 400);
  const rotations = new Set(layout.positions.map((position) => position.rotation));
  assert.equal(rotations.size, 2);
  assert.ok(layout.positions.some((position) => position.direction === "south"));
  assert.ok(layout.positions.some((position) => position.direction === "west"));
  assert.ok(layout.positions.some((position) => position.direction === "north"));
});

test("doubles are perpendicular to the chain and retain collision-free bounds", () => {
  const doubleIndexes = Array.from({ length: 28 }, (_, index) => index);
  const layout = calculateSnakeLayout(28, 720, 400, doubleIndexes);

  for (const [index, position] of layout.positions.entries()) {
    const followsHorizontalChain = position.direction === "east" || position.direction === "west";
    assert.equal(position.rotation === 90, followsHorizontalChain);
    assert.equal(position.width, followsHorizontalChain ? 30 : 54);
    assert.equal(position.height, followsHorizontalChain ? 54 : 30);
    for (let otherIndex = index + 1; otherIndex < layout.positions.length; otherIndex += 1) {
      assert.equal(overlaps(position, layout.positions[otherIndex]), false);
    }
    assert.ok(position.x - position.width / 2 >= 0);
    assert.ok(position.y - position.height / 2 >= 0);
    assert.ok(position.x + position.width / 2 <= 720);
    assert.ok(position.y + position.height / 2 <= 400);
  }
});
