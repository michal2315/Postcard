import { gapHeight, POSTBOX_WIDTH, type PostboxPair, type Screen } from './paper-plane-game';

const CAP_HEIGHT = 18;
const CAP_OVERHANG = 5;
const RED = '#d6001c';
const DARK_RED = '#a80016';
const NAVY = '#05043d';
const GOLD = '#ffc94a';

/** Draws every postbox pair onto the canvas, sizing the canvas to the screen first. */
export function drawPostboxes(canvas: HTMLCanvasElement, postboxes: readonly PostboxPair[], screen: Screen): void {
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.round(screen.width * pixelRatio);
  const height = Math.round(screen.height * pixelRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const context = canvas.getContext('2d');
  if (!context) {
    return;
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, screen.width, screen.height);
  context.shadowColor = 'rgba(5, 4, 61, 0.35)';
  context.shadowBlur = 8;

  const halfGap = gapHeight(screen) / 2;
  for (const pair of postboxes) {
    drawStandingPostbox(context, pair.x, pair.gapCenterY + halfGap, screen.height);
    // The hanging one is the standing one mirrored across the middle of the gap, so its cap faces the gap too.
    context.save();
    context.translate(0, 2 * pair.gapCenterY);
    context.scale(1, -1);
    drawStandingPostbox(context, pair.x, pair.gapCenterY + halfGap, screen.height);
    context.restore();
  }
}

/** A red pillar box whose cap is at `top`, with a body long enough to reach past any edge of the screen. */
function drawStandingPostbox(context: CanvasRenderingContext2D, x: number, top: number, length: number): void {
  context.fillStyle = RED;
  context.fillRect(x, top + CAP_HEIGHT / 2, POSTBOX_WIDTH, length);

  context.fillStyle = DARK_RED;
  context.beginPath();
  context.roundRect(x - CAP_OVERHANG, top, POSTBOX_WIDTH + 2 * CAP_OVERHANG, CAP_HEIGHT, 7);
  context.fill();

  context.save();
  context.shadowColor = 'transparent';
  context.fillStyle = NAVY;
  context.beginPath();
  context.roundRect(x + POSTBOX_WIDTH * 0.2, top + CAP_HEIGHT + 12, POSTBOX_WIDTH * 0.6, 6, 3);
  context.fill();
  context.fillStyle = GOLD;
  context.fillRect(x, top + CAP_HEIGHT + 28, POSTBOX_WIDTH, 3);
  context.restore();
}
