export const TILE_WIDTH = 54;
export const TILE_HEIGHT = 30;
export const TURN_TILE_WIDTH = 30;
export const TURN_TILE_HEIGHT = 54;

export function calculateSnakeLayout(count, width = 720, height = 400) {
  if (!Number.isInteger(count) || count < 0) throw new RangeError("Daş sayı mənfi ola bilməz.");
  if (count === 0) return { positions: [], bounds: { left: 0, top: 0, right: 0, bottom: 0 }, scale: 1 };

  const margin = 34;
  const step = 58;
  const horizontalCapacity = Math.max(5, Math.min(8, Math.floor((width - margin * 2) / step)));
  const verticalCapacity = Math.max(4, Math.min(5, Math.floor((height - margin * 2) / step)));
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
      const isTurn = index === 0 && positions.length > 0;
      positions.push({
        x: isTurn && segment.direction === "south"
          ? x - (isHorizontal ? 0 : 0)
          : x,
        y,
        direction: segment.direction,
        rotation: isHorizontal ? 0 : 90,
        width: isHorizontal ? TILE_WIDTH : TURN_TILE_WIDTH,
        height: isHorizontal ? TILE_HEIGHT : TURN_TILE_HEIGHT,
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
