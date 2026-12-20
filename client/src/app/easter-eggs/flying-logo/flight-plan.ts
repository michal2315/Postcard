interface Point {
  x: number;
  y: number;
}

/** The folded airplane's nose points up and to the right. Turning it by this much makes it point straight right. */
export const NOSE_ANGLE_DEGREES = 47;

/**
 * The outline of the paper: a square, half folded, then an airplane.
 * Every step lists the same six corners in the same order (nose, left wing, left fold, keel,
 * right fold, right wing), which is what lets the browser morph between them.
 */
export const PAPER_FOLD_STEPS = [
  'polygon(100% 0%, 0% 0%, 0% 50%, 0% 100%, 50% 100%, 100% 100%)',
  'polygon(100% 0%, 0% 22%, 14% 56%, 18% 98%, 50% 86%, 92% 100%)',
  'polygon(98% 6%, 2% 44%, 34% 60%, 38% 94%, 52% 70%, 80% 90%)',
] as const;

/** An SVG path: swoop down from the logo, loop the loop mid-screen, then climb out on the right. */
export function drawFlightPath(takeOffPoint: Point, screenWidth: number, screenHeight: number): string {
  const loopStart: Point = { x: screenWidth * 0.48, y: screenHeight * 0.66 };
  const loopRadius = Math.min(screenWidth, screenHeight) * 0.17;
  const exitPoint: Point = { x: screenWidth + 100, y: screenHeight * 0.15 };

  return [
    `M ${takeOffPoint.x} ${takeOffPoint.y}`,
    `C ${screenWidth * 0.2} ${takeOffPoint.y}, ${screenWidth * 0.25} ${loopStart.y}, ${loopStart.x} ${loopStart.y}`,
    `a ${loopRadius} ${loopRadius} 0 0 0 0 ${-2 * loopRadius}`,
    `a ${loopRadius} ${loopRadius} 0 0 0 0 ${2 * loopRadius}`,
    `C ${screenWidth * 0.7} ${loopStart.y}, ${screenWidth * 0.85} ${screenHeight * 0.4}, ${exitPoint.x} ${exitPoint.y}`,
  ].join(' ');
}
