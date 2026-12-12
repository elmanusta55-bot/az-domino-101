export const TILE_WIDTH = 54;
export const TILE_HEIGHT = 30;
export const TURN_TILE_WIDTH = 30;
export const TURN_TILE_HEIGHT = 54;

export function calculateSnakeLayout(count, width = 720, height = 400, doubleIndexes = []) {
  if (!Number.isInteger(count) || count < 0) throw new RangeError("Daş sayı mənfi ola bilməz.");
  if (count === 0) return { positions: [], bounds: { left: 0, top: 0, right: 0, bottom: 0 }, scale: 1 };

  const doubles = new Set(doubleIndexes);
  const margin = 34;
  const step = 58;
  const horizontalCapacity = Math.max(5, Math.min(8, Math.floor((width - margin * 2) / step)));
  const verticalCapacity = Math.max(3, Math.min(4, Math.floor((height - margin * 2) / step)));
  const segments = [];
  let remaining = count;
  let direction = "east";
  while (remaining > 0) {
    const segmentLength = direction === "east" || direction === "west"
      ? horizontalCapacity
      : verticalCapacity;
    const length = Math.min(segmentLength, remaining);
    segments.push({ direction, length });
    remaining -= length;
    direction = { east: "south", south: "west", west: "north", north: "east" }[direction];
  }

  const positions = [];
  let x = margin;
  let y = margin;
  for (const segment of segments) {
    for (let index = 0; index < segment.length; index += 1) {
      const isHorizontal = segment.direction === "east" || segment.direction === "west";
      const isDouble = doubles.has(positions.length);
      const rotation = (isHorizontal ? 0 : 90) + (isDouble ? 90 : 0);
      const isVertical = rotation % 180 === 90;
      positions.push({
        x,
        y,
        direction: segment.direction,
        rotation: rotation % 180,
        width: isVertical ? TILE_HEIGHT : TILE_WIDTH,
        height: isVertical ? TILE_WIDTH : TILE_HEIGHT,
      });

      if (index < segment.length - 1) {
        if (segment.direction === "east") x += step;
        if (segment.direction === "west") x -= step;
        if (segment.direction === "south") y += step;
        if (segment.direction === "north") y -= step;
      }
    }

    const last = positions.at(-1);
    if (segment.direction === "east") {
      x = last.x;
      y = last.y + step;
    } else if (segment.direction === "south") {
      x = last.x;
      y = last.y + step;
    } else if (segment.direction === "west") {
      x = last.x;
      y = last.y - step;
    } else if (segment.direction === "north") {
      x = last.x + step;
      y = last.y;
    }
  }

  const left = Math.max(0, Math.min(...positions.map((position) => position.x - position.width / 2)) - 8);
  const top = Math.max(0, Math.min(...positions.map((position) => position.y - position.height / 2)) - 8);
  const right = Math.max(...positions.map((position) => position.x + position.width / 2)) + 8;
  const bottom = Math.max(...positions.map((position) => position.y + position.height / 2)) + 8;
  return {
    positions,
    bounds: { left, top, right, bottom, width: right - left, height: bottom - top },
  };
}
