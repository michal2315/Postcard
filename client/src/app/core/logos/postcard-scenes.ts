import type { SceneId } from '@postcard/shared';
import type { ColourShades } from './colour-shades';

/**
 * The pictures an app can pick for its postcard logo. They have no colours of their own: each is drawn
 * in the shades it's given. They all fill the same area, 44 by 58 from (24, 41), where the picture
 * sits on the postcard (see logo-drawing.ts).
 */

export const SCENE_IDS: readonly SceneId[] = [
  'mountains', 'balloon', 'sailboat', 'lighthouse', 'big-ben', 'london-bus', 'rocket', 'cactus', 'whale', 'tent',
];

export const SCENE_NAMES: Record<SceneId, string> = {
  mountains: 'Mountains', balloon: 'Hot-air balloon', sailboat: 'Sailboat', lighthouse: 'Lighthouse', 'big-ben': 'Big Ben',
  'london-bus': 'London bus', rocket: 'Rocket', cactus: 'Cactus', whale: 'Whale', tent: 'Tent',
};

const stars = '<g fill="#fff"><circle cx="30" cy="48" r="1"/><circle cx="38" cy="55" r=".8"/><circle cx="62" cy="64" r="1"/><circle cx="29" cy="68" r=".8"/><circle cx="64" cy="46" r=".7"/></g>';
const cloud = (x: number, y: number) => `<g fill="#fff"><circle cx="${x}" cy="${y}" r="3"/><circle cx="${x + 4}" cy="${y - 1.5}" r="4"/><circle cx="${x + 8.5}" cy="${y}" r="3"/></g>`;
const wave = (y: number) => `<path d="M26 ${y} q4 -3 8 0 t8 0 t8 0 t8 0 t8 0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`;
const sky = (colour: string) => `<rect x="24" y="41" width="44" height="58" fill="${colour}"/>`;

export const SCENES: Record<SceneId, (shades: ColourShades) => string> = {
  mountains: (shades) => sky(shades.pale) + `<circle cx="57" cy="54" r="6.5" fill="${shades.soft}"/>
    <polygon points="14,99 36,61 58,99" fill="${shades.mid}"/><polygon points="36,61 41,69.6 37.5,68 35,71 31,69.6" fill="#fff"/>
    <polygon points="33,99 54,70 75,99" fill="${shades.main}"/><polygon points="54,70 75,99 54,99" fill="${shades.deep}"/>
    <polygon points="54,70 59.1,77 56,76 53.5,79 48.9,77" fill="#fff"/><rect x="24" y="94" width="44" height="5" fill="${shades.ink}"/>`,
  balloon: (shades) => sky(shades.pale) + cloud(27, 52) + cloud(57, 77) + `<ellipse cx="34" cy="101" rx="20" ry="9" fill="${shades.mid}"/><ellipse cx="62" cy="102" rx="16" ry="8" fill="${shades.soft}"/>
    <path d="M42.5 78 L44 84 M49.5 78 L48 84" stroke="${shades.ink}" stroke-width="1"/>
    <path d="M46 46 C37 46 32 52.5 32 60 C32 68 39 73 42 79 H50 C53 73 60 68 60 60 C60 52.5 55 46 46 46Z" fill="${shades.main}"/>
    <path d="M46 46 C41.5 50 40.5 55 40.5 60 C40.5 68 43 73 44.5 79 H47.5 C49 73 51.5 68 51.5 60 C51.5 55 50.5 50 46 46Z" fill="${shades.deep}"/>
    <rect x="42.5" y="83.5" width="7" height="5.5" rx="1.2" fill="${shades.ink}"/>`,
  sailboat: (shades) => sky(shades.pale) + `<circle cx="34" cy="55" r="6" fill="${shades.soft}"/><rect x="24" y="83" width="44" height="16" fill="${shades.mid}"/>
    <polygon points="48,47 48,80 63,80" fill="${shades.main}"/><polygon points="45.5,54 45.5,80 33,80" fill="${shades.deep}"/>
    <polygon points="30,82 64,82 58,90 36,90" fill="${shades.ink}"/>` + wave(95),
  lighthouse: (shades) => sky(shades.pale) + `<polygon points="47,57.5 70,48 70,67" fill="#fff"/><rect x="24" y="89" width="44" height="10" fill="${shades.mid}"/>
    <polygon points="39,91 55,91 51.5,61 42.5,61" fill="${shades.main}"/><polygon points="41.3,70 52.7,70 53.7,79 40.3,79" fill="#fff"/>
    <rect x="43" y="54.5" width="8" height="6" fill="#fff" stroke="${shades.deep}" stroke-width="1.5"/><polygon points="41,54.5 47,46 53,54.5" fill="${shades.deep}"/>
    <path d="M30 99 Q34 89 47 89.5 Q60 89 63 99Z" fill="${shades.ink}"/>`,
  'big-ben': (shades) => sky(shades.pale) + cloud(26, 55) + `<rect x="24" y="84" width="16" height="15" fill="${shades.soft}"/><rect x="54" y="80" width="14" height="19" fill="${shades.mid}"/>
    <rect x="38.5" y="70" width="15" height="29" fill="${shades.main}"/><path d="M42 77 V96 M46 77 V96 M50 77 V96" stroke="${shades.pale}" stroke-width="1.5" stroke-linecap="round"/>
    <polygon points="37.5,59 54.5,59 46,43" fill="${shades.ink}"/><rect x="36" y="58" width="20" height="15.5" rx="1" fill="${shades.deep}"/>
    <circle cx="46" cy="65.7" r="5.8" fill="#fff"/><path d="M46 62 V65.7 L48.7 67.3" fill="none" stroke="${shades.ink}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  'london-bus': (shades) => sky(shades.pale) + cloud(28, 49) + `<path d="M24 70 H30 V62 H36 V99 H24Z M56 99 V66 H62 V74 H68 V99Z" fill="${shades.soft}"/><rect x="24" y="92" width="44" height="7" fill="${shades.mid}"/>
    <rect x="35" y="88" width="5" height="7" rx="1" fill="${shades.ink}"/><rect x="52" y="88" width="5" height="7" rx="1" fill="${shades.ink}"/>
    <rect x="32.5" y="53" width="27" height="38.5" rx="4" fill="${shades.main}"/><rect x="35.5" y="57" width="21" height="9" rx="1.5" fill="#fff"/><path d="M46 57 V66" stroke="${shades.main}" stroke-width="1.5"/>
    <rect x="38" y="68.5" width="16" height="4" rx="1" fill="${shades.ink}"/><rect x="35.5" y="75" width="21" height="8.5" rx="1.5" fill="#fff"/>
    <rect x="32.5" y="86" width="27" height="1.5" fill="${shades.deep}"/><circle cx="37" cy="86.5" r="1.8" fill="#fff"/><circle cx="55" cy="86.5" r="1.8" fill="#fff"/>`,
  rocket: (shades) => sky(shades.ink) + stars + `<ellipse cx="46" cy="103" rx="30" ry="13" fill="${shades.deep}"/>
    <path d="M41 76 Q46 95 51 76Z" fill="${shades.soft}"/><polygon points="39,65 31.5,79 39.5,76" fill="${shades.main}"/><polygon points="53,65 60.5,79 52.5,76" fill="${shades.main}"/>
    <path d="M46 45 Q55 56 53 77 H39 Q37 56 46 45Z" fill="#fff"/><path d="M46 45 Q50.6 50.6 52.3 58 H39.7 Q41.4 50.6 46 45Z" fill="${shades.main}"/>
    <circle cx="46" cy="65" r="3.8" fill="${shades.ink}" stroke="${shades.mid}" stroke-width="1.5"/>`,
  cactus: (shades) => sky(shades.pale) + `<circle cx="46" cy="66" r="15" fill="${shades.soft}"/><ellipse cx="32" cy="100" rx="22" ry="11" fill="${shades.mid}"/><ellipse cx="62" cy="101" rx="18" ry="9" fill="${shades.deep}"/>
    <g fill="none" stroke="${shades.main}" stroke-linecap="round" stroke-linejoin="round"><path d="M46 95 V59" stroke-width="9"/><path d="M46 82 H35.5 V71 M46 77 H57 V66" stroke-width="6"/></g>
    <path d="M46 60 V63 M46 69 V72 M46 78 V81 M46 87 V90 M35.5 74 V76 M57 69 V71" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`,
  whale: (shades) => sky(shades.pale) + `<circle cx="57" cy="51" r="5" fill="${shades.soft}"/>
    <path d="M43 71 C35 71 28.5 65 28 55 C36 55.5 43 58 46 64 C49 58 56 55.5 64 55 C63.5 65 57 71 49 71 C49 78 51 85 55 92 H37 C41 85 43 78 43 71Z" fill="${shades.main}"/>
    <path d="M46 64 C49 58 56 55.5 64 55 C63.5 65 57 71 49 71 C49 78 51 85 55 92 H46Z" fill="${shades.deep}"/>
    <rect x="24" y="86" width="44" height="13" fill="${shades.mid}"/>` + wave(87) + wave(94),
  tent: (shades) => sky(shades.ink) + stars + `<circle cx="54" cy="53" r="5.5" fill="${shades.pale}"/><ellipse cx="46" cy="99" rx="34" ry="15" fill="${shades.deep}"/><rect x="24" y="92" width="44" height="7" fill="${shades.mid}"/>
    <path d="M46 65 L43.5 61.5 M46 65 L48.5 61.5" stroke="${shades.pale}" stroke-width="1.3" stroke-linecap="round"/><polygon points="27.5,93 46,65 64.5,93" fill="${shades.main}"/><polygon points="46,65 40,93 52,93" fill="${shades.pale}"/><polygon points="46,65 46,93 52,93" fill="${shades.soft}"/>`,
};
