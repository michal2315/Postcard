import type { Area, LogoStudy } from './logo-study.js';
import { distancesToMarked, lengthOf, type Outline, type Point, pointsAlong, signedAreaOf, smooth, traceOutlines } from './outline.js';

export interface StampShape {
  width: number;
  height: number;
  /** The middles of the holes along the edge. */
  holes: readonly Point[];
  /** Draws the whole stamp, or the part inside its margin, as one SVG shape with these attributes. */
  drawPaper: (attributes: string) => string;
  drawPrintedArea: (attributes: string) => string;
  /** Where the logo goes, when the stamp follows its outline. */
  logoArea?: Area;
}

/** Every stamp covers about the same area as a square with this side, whatever its shape. */
export const TYPICAL_SIDE = 104;
/** The unprinted edge of the paper. */
export const MARGIN = 8;
const HOLE_SPACING = 8;

export function chooseStampShape(study: LogoStudy): StampShape {
  if (study.isRound) {
    return roundShape();
  }
  return (study.hasBackground ? null : outlineShape(study)) ?? rectangularShape(study.box.width / study.box.height);
}

function roundShape(): StampShape {
  const radius = TYPICAL_SIDE / 2 + 4;
  const holeCount = Math.round((2 * Math.PI * radius) / HOLE_SPACING);
  const holes = Array.from({ length: holeCount }, (_, index): Point => {
    const angle = (index / holeCount) * 2 * Math.PI;
    return [radius + radius * Math.cos(angle), radius + radius * Math.sin(angle)];
  });
  const drawCircle = (size: number, attributes: string): string => `<circle cx="${radius}" cy="${radius}" r="${size}" ${attributes}/>`;
  return {
    width: radius * 2,
    height: radius * 2,
    holes,
    drawPaper: (attributes) => drawCircle(radius, attributes),
    drawPrintedArea: (attributes) => drawCircle(radius - MARGIN - 1, attributes),
  };
}

/** Wide logos give wide stamps, up to this many times as wide as tall. */
export const WIDEST_ASPECT = 2;

function rectangularShape(logoAspect: number): StampShape {
  const aspect = Math.min(WIDEST_ASPECT, Math.max(1 / WIDEST_ASPECT, logoAspect));
  const toWholeHoles = (length: number): number => Math.round(length / HOLE_SPACING) * HOLE_SPACING;
  const width = toWholeHoles(TYPICAL_SIDE * Math.sqrt(aspect));
  const height = toWholeHoles(TYPICAL_SIDE / Math.sqrt(aspect));

  const holes: Point[] = [];
  for (let x = 0; x <= width; x += HOLE_SPACING) {
    holes.push([x, 0], [x, height]);
  }
  for (let y = HOLE_SPACING; y < height; y += HOLE_SPACING) {
    holes.push([0, y], [width, y]);
  }
  const drawRectangle = (inset: number, attributes: string): string =>
    `<rect x="${inset}" y="${inset}" width="${width - inset * 2}" height="${height - inset * 2}" ${attributes}/>`;
  return {
    width,
    height,
    holes,
    drawPaper: (attributes) => drawRectangle(0, attributes),
    drawPrintedArea: (attributes) => drawRectangle(MARGIN, attributes),
  };
}

/** The space between the logo and the printed line around it. */
const LOGO_TO_LINE = 6;
/** Gaps and dents in the logo up to about twice this wide are filled in. */
const FILLED_GAP = 13;

/**
 * A stamp cut around the logo, or `null` when a plain one looks better: the logo is close to a rectangle,
 * is in separate pieces, or is so ragged that the holes wouldn't line up nicely.
 */
function outlineShape({ coverage, columns, box }: LogoStudy): StampShape | null {
  const scale = (TYPICAL_SIDE * 0.86) / Math.sqrt(box.width * box.height);
  const paperDistance = (LOGO_TO_LINE + MARGIN) / scale;
  const filledGap = FILLED_GAP / scale;

  // The logo in the middle of a larger grid, with room for the paper around it.
  const padding = Math.ceil(paperDistance + filledGap) + 3;
  const gridColumns = box.width + padding * 2;
  const gridRows = box.height + padding * 2;
  const logoGrid = new Uint8Array(gridColumns * gridRows);
  for (let y = 0; y < box.height; y++) {
    const rowStart = (y + box.y) * columns + box.x;
    logoGrid.set(coverage.subarray(rowStart, rowStart + box.width), (y + padding) * gridColumns + padding);
  }

  // Growing the logo further than needed and shrinking it back fills in narrow gaps and sharp dents.
  const outsideGrown = distancesToMarked(logoGrid, gridColumns, gridRows).map((distance) => Number(distance > paperDistance + filledGap));
  const depths = distancesToMarked(outsideGrown, gridColumns, gridRows).map((depth) => depth - filledGap);
  const paperOutlines = traceOutlines(depths, gridColumns, gridRows, 0);
  const paperEdge = paperOutlines[0];
  const printedEdge = traceOutlines(depths, gridColumns, gridRows, MARGIN / scale)[0];
  if (!paperEdge || !printedEdge) {
    return null;
  }

  const direction = Math.sign(signedAreaOf(paperEdge));
  const paperArea = Math.abs(signedAreaOf(paperEdge));
  // Holes in the logo run the other way round, so they don't count as pieces.
  const pieces = paperOutlines.filter((outline) => signedAreaOf(outline) * direction > paperArea * 0.02);
  const left = Math.min(...paperEdge.map(([x]) => x));
  const right = Math.max(...paperEdge.map(([x]) => x));
  const top = Math.min(...paperEdge.map(([, y]) => y));
  const bottom = Math.max(...paperEdge.map(([, y]) => y));
  const isNearlyRectangular = paperArea / ((right - left) * (bottom - top)) > 0.9;
  // 1 for a circle, and more the longer the edge is for its area.
  const raggedness = lengthOf(smooth(paperEdge)) ** 2 / (4 * Math.PI * paperArea);
  if (pieces.length > 1 || isNearlyRectangular || raggedness > 2.1) {
    return null;
  }

  const toStamp = (outline: Outline): Outline => smooth(outline).map(([x, y]) => [(x - left) * scale, (y - top) * scale]);
  const stampEdge = toStamp(paperEdge);
  return {
    width: (right - left) * scale,
    height: (bottom - top) * scale,
    holes: pointsAlong(stampEdge, HOLE_SPACING),
    drawPaper: (attributes) => drawPath(stampEdge, attributes),
    drawPrintedArea: (attributes) => drawPath(toStamp(printedEdge), attributes),
    logoArea: { x: (padding - left) * scale, y: (padding - top) * scale, width: box.width * scale, height: box.height * scale },
  };
}

function drawPath(outline: Outline, attributes: string): string {
  return `<path d="M${outline.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z" ${attributes}/>`;
}
