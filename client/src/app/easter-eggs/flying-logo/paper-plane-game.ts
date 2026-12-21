/**
 * The rules of the paper airplane game: gravity pulls the airplane down, each flap lifts it,
 * and pairs of postboxes scroll in from the right with a gap to fly through.
 * Everything is in screen pixels, with y growing downwards.
 */

export interface Screen {
  width: number;
  height: number;
}

/** One postbox hanging from the top of the screen and one standing on the bottom, with a gap between them. */
export interface PostboxPair {
  x: number;
  gapCenterY: number;
  passed: boolean;
}

export interface PaperPlaneGame {
  planeX: number;
  planeY: number;
  /** Pixels per second; negative is upwards. */
  fallSpeed: number;
  postboxes: PostboxPair[];
  score: number;
  crashed: boolean;
}

export const POSTBOX_WIDTH = 60;
const POSTBOX_SPACING = 300;
const SCROLL_SPEED = 220;
const GRAVITY = 1500;
const FLAP_SPEED = 470;
const MAX_FALL_SPEED = 750;
/** The airplane's hitbox is a circle a little smaller than the drawing, so near misses count as misses. */
const PLANE_RADIUS = 14;
/** Where across the screen the airplane settles while playing. */
const CRUISING_X_SHARE = 0.28;
/** How quickly the airplane glides from wherever it was caught to its cruising spot. */
const GLIDE_RATE = 2;

export function gapHeight(screen: Screen): number {
  return clamp(screen.height * 0.3, 150, 230);
}

/** Starts a game with the airplane where it is now, giving it one flap so it does not drop straight away. */
export function startGame(planeX: number, planeY: number, screen: Screen): PaperPlaneGame {
  return {
    planeX,
    planeY: clamp(planeY, 60, screen.height - 100),
    fallSpeed: -FLAP_SPEED,
    postboxes: [],
    score: 0,
    crashed: false,
  };
}

export function startOver(screen: Screen): PaperPlaneGame {
  return startGame(screen.width * CRUISING_X_SHARE, screen.height / 2, screen);
}

export function flap(game: PaperPlaneGame): void {
  if (!game.crashed) {
    game.fallSpeed = -FLAP_SPEED;
  }
}

/** Moves the game on by a few milliseconds. After a crash the airplane keeps falling, and the postboxes stop. */
export function advance(game: PaperPlaneGame, seconds: number, screen: Screen): void {
  game.fallSpeed = Math.min(game.fallSpeed + GRAVITY * seconds, MAX_FALL_SPEED);
  game.planeY += game.fallSpeed * seconds;
  if (game.crashed) {
    return;
  }

  const cruisingX = screen.width * CRUISING_X_SHARE;
  game.planeX += (cruisingX - game.planeX) * Math.min(1, seconds * GLIDE_RATE);
  // The top of the screen is a ceiling to bump against, not something to crash into.
  if (game.planeY < PLANE_RADIUS) {
    game.planeY = PLANE_RADIUS;
    game.fallSpeed = Math.max(0, game.fallSpeed);
  }

  for (const pair of game.postboxes) {
    pair.x -= SCROLL_SPEED * seconds;
    if (!pair.passed && pair.x + POSTBOX_WIDTH < game.planeX) {
      pair.passed = true;
      game.score++;
    }
  }
  game.postboxes = game.postboxes.filter((pair) => pair.x + POSTBOX_WIDTH > -20);

  const lastPair = game.postboxes.at(-1);
  if (!lastPair || lastPair.x < screen.width - POSTBOX_SPACING) {
    game.postboxes.push({
      // The first pair starts well clear of the airplane, even if it was caught near the right edge.
      x: lastPair ? Math.max(lastPair.x + POSTBOX_SPACING, screen.width) : Math.max(screen.width, game.planeX) + 200,
      gapCenterY: pickGapCenter(screen),
      passed: false,
    });
  }

  game.crashed =
    game.planeY + PLANE_RADIUS > screen.height || game.postboxes.some((pair) => hitsPostbox(game, pair, screen));
}

/** Degrees to tilt the airplane: nose up while climbing, nose down while falling, and a dive after a crash. */
export function planeTilt(game: PaperPlaneGame): number {
  const degrees = (Math.atan2(game.fallSpeed, SCROLL_SPEED) * 180) / Math.PI;
  return clamp(degrees, -30, game.crashed ? 90 : 60);
}

function hitsPostbox(game: PaperPlaneGame, pair: PostboxPair, screen: Screen): boolean {
  const halfGap = gapHeight(screen) / 2;
  const right = pair.x + POSTBOX_WIDTH;
  return (
    circleTouchesBox(game.planeX, game.planeY, pair.x, -Infinity, right, pair.gapCenterY - halfGap) ||
    circleTouchesBox(game.planeX, game.planeY, pair.x, pair.gapCenterY + halfGap, right, Infinity)
  );
}

function circleTouchesBox(x: number, y: number, left: number, top: number, right: number, bottom: number): boolean {
  const dx = x - clamp(x, left, right);
  const dy = y - clamp(y, top, bottom);
  return dx * dx + dy * dy < PLANE_RADIUS * PLANE_RADIUS;
}

function pickGapCenter(screen: Screen): number {
  const margin = gapHeight(screen) / 2 + 50;
  const room = screen.height - 2 * margin;
  return room > 0 ? margin + Math.random() * room : screen.height / 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
