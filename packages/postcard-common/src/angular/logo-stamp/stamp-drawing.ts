import { type Area, brightnessOf, type Colour, type LogoStudy } from './logo-study.js';
import { chooseStampShape, MARGIN, type StampShape, WIDEST_ASPECT } from './stamp-shape.js';

export interface Stamp {
  /** An image url, so it works anywhere a picture does. */
  imageUrl: string;
  /** Its natural size. Every stamp covers about the same area, so together they look right at the same scale. */
  width: number;
  height: number;
}

const NIGHT_BLUE: Colour = [18, 14, 50];
const WARM_WHITE: Colour = [255, 252, 244];
const PAPER = '#fdf8ec';

/** An engraved stamp: the dark parts of the logo are printed as fine lines in its own colour. */
export function drawStamp(logoUrl: string, study: LogoStudy): Stamp {
  const shape = chooseStampShape(study);
  const { width, height } = shape;
  const ink = mix(study.mainColour, NIGHT_BLUE, brightnessOf(study.mainColour) > 0.55 ? 0.5 : 0.28);
  const tint = mix(study.mainColour, WARM_WHITE, 0.9);
  const holes = shape.holes.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`).join('');

  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs>
    ${darkPartsFilter(study)}
    <filter id="blur"><feGaussianBlur stdDeviation="9"/></filter>
    <mask id="perforated">${shape.drawPaper('fill="#fff"')}<g fill="#000">${holes}</g></mask>
    <mask id="dark-parts-of-logo"><g filter="url(#dark-parts)">${placeLogo(logoUrl, study, shape)}</g></mask>
    <clipPath id="printed-area">${shape.drawPrintedArea('')}</clipPath>
    <pattern id="lines" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)"><rect width="2.4" height="1.35" fill="${ink}"/></pattern>
  </defs><g mask="url(#perforated)">
    ${shape.drawPaper(`fill="${PAPER}"`)}
    <g clip-path="url(#printed-area)">
      <rect width="${width}" height="${height}" fill="${tint}"/>
      <g mask="url(#dark-parts-of-logo)"><rect width="${width}" height="${height}" fill="${ink}" opacity=".28"/><rect width="${width}" height="${height}" fill="url(#lines)"/></g>
    </g>
    ${shape.drawPrintedArea(`fill="none" stroke="${ink}" stroke-width=".8"`)}
  </g></svg>`;
  return { imageUrl: `data:image/svg+xml,${encodeURIComponent(drawing)}`, width, height };
}

/**
 * Turns the logo into black and white, the wrong way round: its dark parts become white, where the mask lets the ink through.
 * Its darkest and lightest parts are stretched to the full range, so every logo prints with good contrast.
 */
function darkPartsFilter({ hasBackground, isPale, darkest, lightest }: LogoStudy): string {
  const from = isPale ? 0.05 : darkest;
  // The paper around a see-through logo is its lightest part.
  const to = hasBackground || isPale ? lightest : 1;
  const range = Math.max(0.12, to - from);
  const toGrey = '.2126 .7152 .0722 0 0 ';
  const invert = ['R', 'G', 'B'].map((channel) => `<feFunc${channel} type="linear" slope="${-1 / range}" intercept="${1 + from / range}"/>`).join('');
  return `<filter id="dark-parts" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="${toGrey.repeat(3)}0 0 0 1 0"/><feComponentTransfer>${invert}</feComponentTransfer></filter>`;
}

function placeLogo(logoUrl: string, study: LogoStudy, { width, height, logoArea }: StampShape): string {
  const { crop, naturalWidth, naturalHeight } = study;
  const safeLogoUrl = logoUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const place = (area: Area, fit: 'meet' | 'slice'): string =>
    `<svg x="${area.x}" y="${area.y}" width="${area.width}" height="${area.height}" viewBox="${crop.x} ${crop.y} ${crop.width} ${crop.height}" preserveAspectRatio="xMidYMid ${fit}"><image href="${safeLogoUrl}" width="${naturalWidth}" height="${naturalHeight}"/></svg>`;
  const centred = (areaWidth: number, areaHeight: number): Area => ({
    x: (width - areaWidth) / 2,
    y: (height - areaHeight) / 2,
    width: areaWidth,
    height: areaHeight,
  });
  const printedWidth = width - MARGIN * 2;
  const printedHeight = height - MARGIN * 2;

  if (study.hasBackground) {
    // A blurred copy behind the logo fills the gaps that its rounded corners leave.
    const backing = `<g filter="url(#blur)">${place(centred(width * 1.6, height * 1.6), 'slice')}</g>`;
    // Longer than any stamp: show all of it, so a name isn't cut off.
    const isVeryLong = Math.max(crop.width / crop.height, crop.height / crop.width) > WIDEST_ASPECT * 1.1;
    return backing + (isVeryLong ? place(centred(printedWidth, printedHeight), 'meet') : place(centred(printedWidth * 1.14, printedHeight * 1.14), 'slice'));
  }
  const background = study.isPale ? '#0d0d0d' : '#fff';
  return `<rect width="${width}" height="${height}" fill="${background}"/>${place(logoArea ?? centred(printedWidth * 0.8, printedHeight * 0.8), 'meet')}`;
}

function mix(from: Colour, to: Colour, amount: number): string {
  return `rgb(${from.map((channel, index) => Math.round(channel + (to[index]! - channel) * amount)).join()})`;
}
