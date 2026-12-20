/** A point on the chart line the bus drives along, in chart pixels. Left to right, evenly spaced. */
export interface RoadPoint {
  x: number;
  y: number;
}

interface BusPosition extends RoadPoint {
  tiltDegrees: number;
}

/** These match the drawing in bus-ride.html. */
const WHEEL_RADIUS = 3.5;
const WHEEL_BASE = 18;

const DRIVE_DURATION_MS = 7000;
const FALL_DURATION_MS = 800;
export const RIDE_DURATION_MS = DRIVE_DURATION_MS + FALL_DURATION_MS;

/** The bus fades in this far before the line starts. */
const RUN_UP_LENGTH = 34;
const PIXELS_BETWEEN_KEYFRAMES = 3;
const FALL_KEYFRAMES = 10;
const FALL_DEPTH = 130;
const NOSE_DIVE_DEGREES = 80;

/** The whole ride as animation keyframes: along the line, over every bump, then off the end. */
export function planBusRide(road: readonly RoadPoint[]): Keyframe[] {
  const roadEnd = road.at(-1)!.x;
  return [...planDrive(road, roadEnd), ...planFall(busPositionAt(road, roadEnd), roadEnd)];
}

function planDrive(road: readonly RoadPoint[], roadEnd: number): Keyframe[] {
  const driveLength = RUN_UP_LENGTH + roadEnd;
  const keyframeCount = Math.ceil(driveLength / PIXELS_BETWEEN_KEYFRAMES);
  return Array.from({ length: keyframeCount + 1 }, (_, index) => {
    const distance = (index / keyframeCount) * driveLength;
    const elapsedMs = (index / keyframeCount) * DRIVE_DURATION_MS;
    const opacity = Math.min(1, distance / RUN_UP_LENGTH);
    return toKeyframe(busPositionAt(road, distance - RUN_UP_LENGTH), opacity, elapsedMs);
  });
}

/** The bus keeps its speed, but the road is gone. */
function planFall(edge: BusPosition, roadEnd: number): Keyframe[] {
  const fallLength = ((RUN_UP_LENGTH + roadEnd) / DRIVE_DURATION_MS) * FALL_DURATION_MS;
  return Array.from({ length: FALL_KEYFRAMES }, (_, index) => {
    const progress = (index + 1) / FALL_KEYFRAMES;
    const position: BusPosition = {
      x: edge.x + fallLength * progress,
      y: edge.y + FALL_DEPTH * progress ** 2,
      tiltDegrees: edge.tiltDegrees + (NOSE_DIVE_DEGREES - edge.tiltDegrees) * progress,
    };
    const opacity = Math.min(1, (1 - progress) * 2.5);
    return toKeyframe(position, opacity, DRIVE_DURATION_MS + FALL_DURATION_MS * progress);
  });
}

function toKeyframe({ x, y, tiltDegrees }: BusPosition, opacity: number, elapsedMs: number): Keyframe {
  return {
    offset: Math.min(1, elapsedMs / RIDE_DURATION_MS),
    opacity,
    transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${tiltDegrees.toFixed(1)}deg)`,
  };
}

/** Where the middle of the bus is, and how far it tips, with both wheels touching the road. */
function busPositionAt(road: readonly RoadPoint[], x: number): BusPosition {
  const backWheelY = smoothWheelHeightAt(road, x - WHEEL_BASE / 2);
  const frontWheelY = smoothWheelHeightAt(road, x + WHEEL_BASE / 2);
  return {
    x,
    y: (backWheelY + frontWheelY) / 2,
    tiltDegrees: (Math.atan2(frontWheelY - backWheelY, WHEEL_BASE) * 180) / Math.PI,
  };
}

/** A little suspension, so sharp steps in the line don't make the bus jump. */
function smoothWheelHeightAt(road: readonly RoadPoint[], x: number): number {
  const nearbyHeights = [-4, -2, 0, 2, 4].map((distance) => wheelHeightAt(road, x + distance));
  return nearbyHeights.reduce((sum, height) => sum + height, 0) / nearbyHeights.length;
}

/** The centre of a wheel resting on the road: the highest spot under the wheel holds it up. */
function wheelHeightAt(road: readonly RoadPoint[], x: number): number {
  let wheelY = Infinity;
  for (let distance = -WHEEL_RADIUS; distance <= WHEEL_RADIUS; distance += 0.5) {
    const tyreHeight = Math.sqrt(WHEEL_RADIUS ** 2 - distance ** 2);
    wheelY = Math.min(wheelY, roadHeightAt(road, x + distance) - tyreHeight);
  }
  return wheelY;
}

/** The road carries on flat before the first point and after the last one. */
function roadHeightAt(road: readonly RoadPoint[], x: number): number {
  const lastIndex = road.length - 1;
  const position = Math.min(lastIndex, Math.max(0, (x / road[lastIndex]!.x) * lastIndex));
  const before = road[Math.floor(position)]!;
  const after = road[Math.ceil(position)]!;
  return before.y + (after.y - before.y) * (position % 1);
}
