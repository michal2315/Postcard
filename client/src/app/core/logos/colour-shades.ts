/**
 * Turns the one colour an app picks into the light and dark shades its logo is drawn in.
 * It works in OKLCH, where the same lightness looks equally light in every hue, so any colour gives a readable logo.
 */

export interface ColourShades {
  /** The square behind the postcard: the picked colour itself. */
  tile: string;
  /** From almost white... */
  pale: string;
  soft: string;
  mid: string;
  main: string;
  deep: string;
  /** ...to almost black. */
  ink: string;
}

const clamp = (value: number, lowest: number, highest: number): number => Math.min(highest, Math.max(lowest, value));

/** Splits a `#rrggbb` colour into how light, how strong and which hue it is. */
function readColour(hexCode: string): { lightness: number; strength: number; hue: number } {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hexCode.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const greenRed = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short;
  const blueYellow = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short;
  return {
    lightness: 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    strength: Math.hypot(greenRed, blueYellow),
    hue: (Math.atan2(blueYellow, greenRed) * 180 / Math.PI + 360) % 360,
  };
}

function toHexCode(lightness: number, strength: number, hue: number): string {
  // Some shades can't be shown on a screen at full strength, so soften until one can.
  for (let softened = strength; ; softened = Math.max(0, softened - 0.004)) {
    const greenRed = softened * Math.cos(hue * Math.PI / 180);
    const blueYellow = softened * Math.sin(hue * Math.PI / 180);
    const long = (lightness + 0.3963377774 * greenRed + 0.2158037573 * blueYellow) ** 3;
    const medium = (lightness - 0.1055613458 * greenRed - 0.0638541728 * blueYellow) ** 3;
    const short = (lightness - 0.0894841775 * greenRed - 1.291485548 * blueYellow) ** 3;
    const channels = [
      4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
      -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
      -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
    ];
    if (softened > 0 && channels.some((channel) => channel < -0.001 || channel > 1.001)) continue;
    return '#' + channels.map((channel) => {
      const limited = clamp(channel, 0, 1);
      const encoded = limited <= 0.0031308 ? limited * 12.92 : 1.055 * limited ** (1 / 2.4) - 0.055;
      return Math.round(encoded * 255).toString(16).padStart(2, '0');
    }).join('');
  }
}

export function shadesOf(hexCode: string): ColourShades {
  const { lightness, strength, hue } = readColour(hexCode);
  const main = clamp(lightness, 0.52, 0.82);
  // Dark yellow looks like mud, so darker yellows lean towards orange.
  const isYellow = hue > 65 && hue < 115 && strength > 0.05;
  const darkHue = isYellow ? 52 : hue;
  return {
    // Very pale picks are darkened a little, or the white card would disappear.
    tile: lightness > 0.88 ? toHexCode(0.88, strength, hue) : hexCode,
    pale: toHexCode(0.955, Math.min(strength, 0.13) * 0.22, hue),
    soft: toHexCode(main + (0.955 - main) * 0.62, strength * 0.45, hue),
    mid: toHexCode(main + (0.955 - main) * 0.32, strength * 0.7, hue),
    main: toHexCode(main, strength, hue),
    deep: toHexCode(main * 0.77, strength * 0.95, darkHue),
    ink: toHexCode(0.29, Math.min(strength, 0.11), darkHue),
  };
}
