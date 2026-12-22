/** Geometry for stamps that follow a logo's outline. Nothing here knows about logos or stamps. */

export type Point = readonly [x: number, y: number];
/** A closed line: the last point joins up with the first. */
export type Outline = readonly Point[];

const FAR_AWAY = 1e9;

/** For every point of a grid, how far it is from the nearest marked one. (Felzenszwalb's distance transform.) */
export function distancesToMarked(marked: ArrayLike<number>, columns: number, rows: number): Float64Array {
  const squaredDistances = Float64Array.from(marked, (mark) => (mark ? 0 : FAR_AWAY));
  for (let x = 0; x < columns; x++) {
    sweepLine(squaredDistances, x, columns, rows);
  }
  for (let y = 0; y < rows; y++) {
    sweepLine(squaredDistances, y * columns, 1, columns);
  }
  return squaredDistances.map(Math.sqrt);
}

/**
 * Updates one row or column. Each point spreads a parabola of squared distances;
 * the answer is the lowest parabola at each place.
 */
function sweepLine(squaredDistances: Float64Array, start: number, step: number, length: number): void {
  const values = Array.from({ length }, (_, index) => squaredDistances[start + index * step]!);
  const crossing = (first: number, second: number): number =>
    (values[second]! + second ** 2 - values[first]! - first ** 2) / (2 * (second - first));

  // The lowest parabolas from left to right, and where each one starts being the lowest.
  const lowest = [0];
  const startsAt = [-Infinity];
  for (let index = 1; index < length; index++) {
    while (crossing(lowest.at(-1)!, index) <= startsAt.at(-1)!) {
      lowest.pop();
      startsAt.pop();
    }
    startsAt.push(crossing(lowest.at(-1)!, index));
    lowest.push(index);
  }

  let current = 0;
  for (let index = 0; index < length; index++) {
    while (current + 1 < lowest.length && startsAt[current + 1]! < index) {
      current++;
    }
    const nearest = lowest[current]!;
    squaredDistances[start + index * step] = (index - nearest) ** 2 + values[nearest]!;
  }
}

/** The outlines around everything in a grid above a level, longest first. Holes run the other way round. (Marching squares.) */
export function traceOutlines(heights: Float64Array, columns: number, rows: number, level: number): Outline[] {
  const points = new Map<string, Point>();
  const nextPoint = new Map<string, string>();
  const heightAt = (x: number, y: number): number => heights[y * columns + x]!;
  const isInside = (x: number, y: number): boolean => heightAt(x, y) > level;

  /** Where the outline crosses between two neighbouring grid points. */
  const addCrossing = (x1: number, y1: number, x2: number, y2: number): string => {
    const key = `${x1},${y1},${x2},${y2}`;
    const part = (level - heightAt(x1, y1)) / (heightAt(x2, y2) - heightAt(x1, y1));
    points.set(key, [x1 + (x2 - x1) * part, y1 + (y2 - y1) * part]);
    return key;
  };

  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < columns - 1; x++) {
      const topLeft = isInside(x, y);
      const topRight = isInside(x + 1, y);
      const bottomRight = isInside(x + 1, y + 1);
      const bottomLeft = isInside(x, y + 1);
      const sides = [
        { from: topLeft, to: topRight, crossing: [x, y, x + 1, y] },
        { from: topRight, to: bottomRight, crossing: [x + 1, y, x + 1, y + 1] },
        { from: bottomRight, to: bottomLeft, crossing: [x, y + 1, x + 1, y + 1] },
        { from: bottomLeft, to: topLeft, crossing: [x, y, x, y + 1] },
      ] as const;
      // Walking around the cell, the outline enters where it turns solid and leaves at the next side where it stops.
      sides.forEach((side, index) => {
        if (side.from || !side.to) {
          return;
        }
        const exit = [1, 2, 3].map((offset) => sides[(index + offset) % 4]!).find((candidate) => candidate.from && !candidate.to)!;
        nextPoint.set(addCrossing(...side.crossing), addCrossing(...exit.crossing));
      });
    }
  }

  const outlines: Point[][] = [];
  for (const firstKey of nextPoint.keys()) {
    const outline: Point[] = [];
    let key: string | undefined = firstKey;
    while (key !== undefined && nextPoint.has(key)) {
      outline.push(points.get(key)!);
      const following: string | undefined = nextPoint.get(key);
      nextPoint.delete(key);
      key = following;
    }
    outlines.push(outline);
  }
  return outlines.sort((first, second) => second.length - first.length);
}

/** Negative or positive depending on which way round the outline runs. */
export function signedAreaOf(outline: Outline): number {
  const doubled = outline.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length]!;
    return sum + x * nextY - nextX * y;
  }, 0);
  return doubled / 2;
}

export function lengthOf(outline: Outline): number {
  return outline.reduce((sum, point, index) => sum + distanceBetween(point, outline[(index + 1) % outline.length]!), 0);
}

/** Irons out the small steps a grid leaves, by averaging each point with its neighbours. */
export function smooth(outline: Outline, reach = 3): Outline {
  const neighbourCount = reach * 2 + 1;
  return outline.map((_, index) => {
    let [totalX, totalY] = [0, 0];
    for (let offset = -reach; offset <= reach; offset++) {
      const [x, y] = outline[(index + offset + outline.length * reach) % outline.length]!;
      totalX += x;
      totalY += y;
    }
    return [totalX / neighbourCount, totalY / neighbourCount] as const;
  });
}

/** Evenly spaced points along an outline, as close to `spacing` apart as fits a whole number of times. */
export function pointsAlong(outline: Outline, spacing: number): Point[] {
  const totalLength = lengthOf(outline);
  const count = Math.max(1, Math.round(totalLength / spacing));
  const step = totalLength / count;
  const found: Point[] = [];
  let walked = 0;
  outline.forEach((point, index) => {
    const following = outline[(index + 1) % outline.length]!;
    const length = distanceBetween(point, following);
    while (found.length < count && found.length * step < walked + length) {
      const part = (found.length * step - walked) / length;
      found.push([point[0] + (following[0] - point[0]) * part, point[1] + (following[1] - point[1]) * part]);
    }
    walked += length;
  });
  return found;
}

function distanceBetween([x1, y1]: Point, [x2, y2]: Point): number {
  return Math.hypot(x2 - x1, y2 - y1);
}
