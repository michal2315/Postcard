/** What a logo looks like: enough to draw a stamp that suits it. */

export type Colour = readonly [red: number, green: number, blue: number];

/** A rectangle in the sampled logo, or on the stamp. */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LogoStudy {
  naturalWidth: number;
  naturalHeight: number;
  /** The logo without the empty edges around it, in its natural size. */
  crop: Area;
  /** Which sampled points the logo covers (1) and which are see-through (0), row by row. */
  coverage: Uint8Array;
  columns: number;
  /** The logo without its empty edges, in sampled points. */
  box: Area;
  /** With its own background it fills the stamp. A see-through logo gets paper around it. */
  hasBackground: boolean;
  isRound: boolean;
  /** A white logo made for dark backgrounds. */
  isPale: boolean;
  mainColour: Colour;
  /** Brightness from 0 to 1, leaving out the few most extreme points. */
  darkest: number;
  lightest: number;
}

/** The longest side the logo is sampled at. */
const SAMPLE_SIZE = 160;

export function brightnessOf([red, green, blue]: Colour): number {
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

export async function studyLogo(logoUrl: string): Promise<LogoStudy> {
  const image = new Image();
  image.src = logoUrl;
  await image.decode();
  const naturalWidth = image.naturalWidth || SAMPLE_SIZE;
  const naturalHeight = image.naturalHeight || SAMPLE_SIZE;
  const scale = SAMPLE_SIZE / Math.max(naturalWidth, naturalHeight);
  const columns = Math.max(1, Math.round(naturalWidth * scale));
  const rows = Math.max(1, Math.round(naturalHeight * scale));
  const pixels = readPixels(image, columns, rows);

  const coverage = new Uint8Array(columns * rows);
  const brightnesses: number[] = [];
  const colours = new ColourCounter();
  let [left, top, right, bottom] = [columns, rows, -1, -1];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const position = y * columns + x;
      if (pixels[position * 4 + 3]! < 128) {
        continue;
      }
      const colour: Colour = [pixels[position * 4]!, pixels[position * 4 + 1]!, pixels[position * 4 + 2]!];
      coverage[position] = 1;
      brightnesses.push(brightnessOf(colour));
      colours.add(colour);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (brightnesses.length === 0) {
    throw new Error('The logo is empty');
  }

  const box: Area = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
  /** Whether the logo covers a place, given as parts of its width and height. */
  const isCoveredAt = (across: number, down: number): boolean =>
    coverage[Math.round(top + (box.height - 1) * down) * columns + Math.round(left + (box.width - 1) * across)] === 1;
  const cornersAt = (inset: number): boolean[] =>
    [inset, 1 - inset].flatMap((across) => [inset, 1 - inset].map((down) => isCoveredAt(across, down)));

  const reachesEverySide = isCoveredAt(0.5, 0.01) && isCoveredAt(0.5, 0.99) && isCoveredAt(0.01, 0.5) && isCoveredAt(0.99, 0.5);
  const isMostlyCovered = brightnesses.length / (box.width * box.height) > 0.72;
  const hasBackground = reachesEverySide && isMostlyCovered && cornersAt(0.18).every(Boolean);

  brightnesses.sort((first, second) => first - second);
  const brightnessAt = (part: number): number => brightnesses[Math.floor((brightnesses.length - 1) * part)]!;
  return {
    naturalWidth,
    naturalHeight,
    crop: { x: box.x / scale, y: box.y / scale, width: box.width / scale, height: box.height / scale },
    coverage,
    columns,
    box,
    hasBackground,
    // A circle is empty a little way in from the corners, where a rounded square isn't.
    isRound: hasBackground && !cornersAt(0.11).some(Boolean) && Math.abs(box.width / box.height - 1) < 0.08,
    isPale: !hasBackground && brightnessAt(0.25) > 0.8,
    mainColour: colours.mainColour(),
    darkest: brightnessAt(0.02),
    lightest: brightnessAt(0.98),
  };
}

function readPixels(image: HTMLImageElement, columns: number, rows: number): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, columns, rows);
  return context.getImageData(0, 0, columns, rows).data;
}

/** Finds the colour a logo is mostly made of. Similar colours count together, and strong ones more than greys and white. */
class ColourCounter {
  private readonly groups = new Map<number, { weight: number; count: number; red: number; green: number; blue: number }>();

  add(colour: Colour): void {
    const [red, green, blue] = colour;
    const key = ((red >> 5) << 6) | ((green >> 5) << 3) | (blue >> 5);
    const group = this.groups.get(key) ?? { weight: 0, count: 0, red: 0, green: 0, blue: 0 };
    group.weight += 0.05 + (Math.max(...colour) - Math.min(...colour)) / 255;
    group.count++;
    group.red += red;
    group.green += green;
    group.blue += blue;
    this.groups.set(key, group);
  }

  mainColour(): Colour {
    const main = [...this.groups.values()].reduce((best, group) => (group.weight > best.weight ? group : best));
    return [main.red / main.count, main.green / main.count, main.blue / main.count];
  }
}
