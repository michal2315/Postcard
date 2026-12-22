import type { ManagedApp, SceneId } from '@postcard/shared';
import { shadesOf } from './colour-shades';
import { SCENE_IDS, SCENES } from './postcard-scenes';

/** Postcard's own navy, behind every team logo. */
const TEAM_COLOUR = '#01004f';

/** Where a team's four pictures go on its postcard. */
const TEAM_PICTURE_CORNERS = [[24, 41], [47, 41], [24, 71], [47, 71]] as const;

/** An app's logo: a postcard with its picture, in shades of its colour. */
export function drawAppLogo(sceneId: SceneId, colour: string): string {
  const shades = shadesOf(colour);
  const picture = `${roundedPictureArea(3)}<g clip-path="url(#picture)">${SCENES[sceneId](shades)}</g>`;
  return drawPostcard(shades.tile, shades.main, picture);
}

/**
 * A team's logo: a postcard with four small pictures, one for each of its first four apps in that app's colour.
 * With fewer apps, the empty places get other pictures in the same apps' colours.
 */
export function drawTeamLogo(apps: readonly Pick<ManagedApp, 'sceneId' | 'colour'>[]): string {
  const shownApps = apps.slice(0, TEAM_PICTURE_CORNERS.length);
  const spareSceneIds = SCENE_IDS.filter((sceneId) => !shownApps.some((app) => app.sceneId === sceneId));

  const pictures = TEAM_PICTURE_CORNERS.map(([left, top], index) => {
    const sceneId = shownApps[index]?.sceneId ?? spareSceneIds[index]!;
    const colour = shownApps.length > 0 ? shownApps[index % shownApps.length]!.colour : TEAM_COLOUR;
    return `<svg x="${left}" y="${top}" width="21" height="28" viewBox="24 41 44 58" preserveAspectRatio="none">
      <g clip-path="url(#picture)">${SCENES[sceneId](shadesOf(colour))}</g></svg>`;
  });
  return drawPostcard(TEAM_COLOUR, TEAM_COLOUR, roundedPictureArea(4) + pictures.join(''));
}

/** Cuts a picture to its area on the postcard, with rounded corners. */
function roundedPictureArea(cornerRadius: number): string {
  return `<clipPath id="picture"><rect x="24" y="41" width="44" height="58" rx="${cornerRadius}"/></clipPath>`;
}

/** The postcard every logo shares. Returned as an image url, so it works anywhere a logo file does. */
function drawPostcard(tileColour: string, stampColour: string, picture: string): string {
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" width="140" height="140">
    <rect width="140" height="140" rx="28" fill="${tileColour}"/>
    <rect x="18" y="35" width="104" height="70" rx="6" fill="#fff"/>
    ${picture}
    <rect x="96" y="43" width="18" height="20" rx="2" fill="#fff" stroke="${stampColour}" stroke-width="2" stroke-dasharray="3 2"/>
    <path d="M76 76 H112 M76 84 H112 M76 92 H102" stroke="#c9ced6" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(drawing)}`;
}
