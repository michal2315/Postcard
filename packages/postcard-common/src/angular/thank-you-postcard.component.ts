import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, input, viewChild } from '@angular/core';
import type { Stamp } from './logo-stamp/stamp-drawing.js';

/** Stamps are drawn about 104 px wide. On the postcard they are a little smaller. */
const STAMP_SCALE = 0.75;
/** When the last fold in the styles is done, plus a moment to see the plane. */
const TAKE_OFF_AFTER_MS = 2850;
const FLIGHT_MS = 1700;
const FLIGHT_STEPS = 50;

/**
 * The thank-you after feedback is sent: the app's own stamp is pressed onto a postcard and postmarked with
 * today's date. Then the postcard folds itself into a paper plane and flies off with the stamp on its wing. Purely decoration, so screen readers skip it.
 * With reduced motion the postmarked postcard just stays there.
 *
 * The paper is made of pieces that together look like one sheet: two halves that become the wings, the two front
 * corners that fold in, and the keel. Each is a polygon that moves from one fold to the next. The nose is on the left.
 */
@Component({
  selector: 'postcard-thank-you-postcard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="plane" #plane>
      <div class="paper">
        <div class="piece top wing"></div>
        <div class="piece bottom wing"></div>
        <div class="address"><i></i><i></i><i></i></div>
        <div class="piece top corner"></div>
        <div class="piece bottom corner"></div>
        <div class="piece keel"></div>
        <div class="postage">
          <img class="stamp" alt="" [src]="stamp().imageUrl" [style.width.px]="stamp().width * scale" />
          <svg class="postmark" viewBox="0 0 132 64" direction="ltr">
            <circle cx="32" cy="32" r="29" /><circle cx="32" cy="32" r="23" stroke-width="1.2" />
            <text x="32" y="33">{{ dayAndMonth }}</text><text x="32" y="45" class="year">{{ year }}</text>
            <path d="M62 17q9-7 17 0t17 0 17 0 17 0M64 27q8-7 16 0t16 0 17 0 17 0M64 37q8-7 16 0t16 0 17 0 17 0M62 47q9-7 17 0t17 0 17 0 17 0" />
          </svg>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host { display: block; height: 168px; pointer-events: none; animation: close-gap 0.35s 3.65s ease-in-out forwards; }
    .plane { width: 236px; height: 148px; margin: 10px auto; }
    .paper {
      position: relative; height: 100%; filter: drop-shadow(0 0 0.6px #a8976c) drop-shadow(0 5px 8px rgb(0 0 0 / 0.18));
      animation: arrive 0.3s ease-out backwards, press 0.24s 0.74s ease-out, press-again 0.24s 1.38s ease-out;
    }
    .piece { position: absolute; inset: 0; background: #f6ecd4; }
    .bottom { transform: scaleY(-1); }
    .wing { clip-path: polygon(0 50%, 0 0, 100% 0, 100% 51%); animation: fold-wing 0.6s 2.1s linear forwards; }
    .bottom.wing { --lit: #e9d9b3; }
    .corner { clip-path: polygon(0 50%, 74px 0, 0 0); opacity: 0; animation: fold-corner 0.6s 2.1s linear forwards; }
    .bottom.corner { --lit: #f3e6c6; }
    .keel { clip-path: polygon(0 50%, 100% 50%, 100% 50%, 100% 50%); background: #bfa974; animation: fold-keel 0.6s 2.1s linear forwards; }

    .address { position: absolute; left: 20px; bottom: 24px; display: grid; gap: 9px; animation: fade 0.15s 2.05s forwards; }
    .address i { width: 88px; height: 3px; border-radius: 2px; background: #cbbb98; }
    .address i:nth-child(2) { width: 70px; }
    .address i:nth-child(3) { width: 48px; }
    .postage { position: absolute; top: 12px; right: 12px; transform-origin: 50% 46%; animation: onto-wing 0.26s 2.44s cubic-bezier(0.6, 0, 0.3, 1) forwards; }
    .stamp {
      display: block; max-width: 128px; max-height: 104px; object-fit: contain; object-position: top right;
      filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.35)); rotate: 4deg;
      animation: stick 0.34s 0.45s cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
    }
    .postmark {
      position: absolute; top: calc(50% - 30px); right: 2px; width: 124px; overflow: visible; rotate: -9deg; opacity: 0.85;
      fill: none; stroke: #2b2750; stroke-width: 2; stroke-linecap: round;
      animation: postmark 0.26s 1.15s cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
    }
    .postmark text { fill: #2b2750; stroke: none; font: 700 14px/1 ui-monospace, Consolas, monospace; text-anchor: middle; }
    .postmark .year { font-size: 10px; }

    @keyframes arrive { from { opacity: 0; transform: translateY(14px); } }
    @keyframes stick { from { opacity: 0; transform: translateY(-46px) scale(1.9) rotate(-16deg); } 45% { opacity: 1; } }
    @keyframes press { 45% { transform: translateY(4px) scale(0.96); } }
    @keyframes press-again { 45% { transform: translateY(4px) scale(0.96) rotate(-1deg); } }
    @keyframes postmark { from { opacity: 0; transform: translateY(-40px) scale(1.8) rotate(14deg); } 45% { opacity: 0.85; } }
    @keyframes fade { to { opacity: 0; } }
    /* The corner is cut off the wing at once: the folding corner piece takes its place. */
    @keyframes fold-wing {
      0% { clip-path: polygon(0 50%, 0 0, 100% 0, 100% 51%); }
      0.1%, 57% { clip-path: polygon(0 50%, 74px 0, 100% 0, 100% 51%); background: #f6ecd4; animation-timing-function: cubic-bezier(0.6, 0, 0.3, 1); }
      100% { clip-path: polygon(2% 50%, 48% 30.5%, 95% 10%, 83% 48%); background: var(--lit, #fbf3df); }
    }
    @keyframes fold-corner {
      0% { opacity: 1; clip-path: polygon(0 50%, 74px 0, 0 0); animation-timing-function: cubic-bezier(0.5, 0, 0.3, 1); }
      20% { background: #dccb9f; }
      43%, 57% { opacity: 1; clip-path: polygon(0 50%, 74px 0, 74px 50%); background: #fffaf0; animation-timing-function: cubic-bezier(0.6, 0, 0.3, 1); }
      100% { opacity: 1; clip-path: polygon(2% 50%, 48% 30.5%, 40% 49.5%); background: var(--lit, #fffaf0); }
    }
    @keyframes fold-keel {
      0%, 57% { clip-path: polygon(0 50%, 100% 50%, 100% 50%, 100% 50%); animation-timing-function: cubic-bezier(0.6, 0, 0.3, 1); }
      100% { clip-path: polygon(2% 50%, 83% 47%, 89% 50%, 83% 53%); }
    }
    @keyframes onto-wing { to { transform: scale(0.4); } }
    @keyframes close-gap { to { height: 0; } }
    @media (prefers-reduced-motion: reduce) { :host, .paper, .piece, .address, .postage, .stamp, .postmark { animation: none; } }
  `,
})
export class ThankYouPostcard {
  readonly stamp = input.required<Stamp>();
  protected readonly scale = STAMP_SCALE;
  protected readonly dayAndMonth = `${twoDigits(new Date().getDate())}.${twoDigits(new Date().getMonth() + 1)}`;
  protected readonly year = new Date().getFullYear();
  private readonly plane = viewChild.required<ElementRef<HTMLElement>>('plane');

  constructor() {
    afterNextRender(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const plane = this.plane().nativeElement;
      plane.animate(flightSteps(plane), { delay: TAKE_OFF_AFTER_MS, duration: FLIGHT_MS, easing: 'cubic-bezier(0.5, 0, 0.75, 0.8)', fill: 'forwards' });
    });
  }
}

function twoDigits(number: number): string {
  return String(number).padStart(2, '0');
}

/** Follows the flight path in small steps, with the nose always pointing where the plane is going. */
function flightSteps(plane: HTMLElement): Keyframe[] {
  const { left, top, width, height } = plane.getBoundingClientRect();
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', drawFlightPath(left + width / 2, top + height / 2));
  const length = path.getTotalLength();
  let turn = 0;
  return Array.from({ length: FLIGHT_STEPS + 1 }, (_, step) => {
    const progress = step / FLIGHT_STEPS;
    const here = path.getPointAtLength(progress * length);
    const behind = path.getPointAtLength(Math.max(0, progress * length - 1));
    const ahead = path.getPointAtLength(progress * length + 1);
    // The nose is on the left, so flying left is no turn at all.
    const heading = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI + 180;
    // Whichever way round is nearest to the last step, so it never spins the long way.
    turn = heading + 360 * Math.round((turn - heading) / 360);
    return { transform: `translate(${here.x}px, ${here.y}px) rotate(${turn}deg) scale(${1 - 0.6 * Math.min(1, progress * 1.6)})` };
  });
}

/** An SVG path from where the plane is (0,0) to beyond the far side of the window. From the left corner it first swoops round. */
function drawFlightPath(centreX: number, centreY: number): string {
  const climb = -centreY * 0.8;
  if (centreX < window.innerWidth / 2) {
    const exit = window.innerWidth - centreX + 120;
    return `M0 0 C-60 0 -110 -40 -110 -105 C-110 -180 -20 -215 60 -190 C200 -146 ${exit * 0.6} ${climb * 0.35} ${exit} ${climb}`;
  }
  const exit = -centreX - 120;
  return `M0 0 C-60 0 -100 -20 -160 -60 C-265 -130 ${exit * 0.6} ${climb * 0.35} ${exit} ${climb}`;
}
