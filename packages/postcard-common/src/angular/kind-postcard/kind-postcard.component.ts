import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { FeedbackKind } from '../../contract/index.js';
import { OLD_PRINT_GRAIN } from './old-print.js';

/**
 * The small vintage postcard on each type of feedback: a broken-down van for a bug, a light bulb flying as a
 * hot-air balloon for an idea, and a postbox for the rest. Only the chosen one moves, so the form stays calm.
 */
@Component({
  selector: 'postcard-kind-postcard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class.moving]': 'isMoving()' },
  template: `
    <svg class="card" viewBox="0 0 240 160">
      <rect width="240" height="160" fill="#fff8e8" />
      <svg x="8" y="8" width="224" height="144" viewBox="0 0 224 144">
        @switch (kind()) {
          @case ('bug') {
            <svg:rect width="224" height="144" fill="#f9b25f" /><svg:rect y="46" width="224" height="50" fill="#ffd07a" /><svg:circle cx="44" cy="62" r="24" fill="#fff0b8" />
            <svg:path d="M0 98 L42 60 L70 82 L116 44 L158 84 L190 64 L224 92 V120 H0 Z" fill="#8a4a7d" /><svg:path d="M116 44 L104 74 L118 68 L128 98 H158 L158 84 Z" fill="#6b3570" />
            <svg:path d="M0 98 Q80 84 224 98 V124 H0 Z" fill="#2b8573" /><svg:rect y="112" width="224" height="32" fill="#332c52" />
            <svg:path d="M8 131h24M56 131h24M104 131h24M152 131h24M200 131h24" stroke="#ffd25e" stroke-width="4" />
            <!-- Drawn around 0,0 and moved into place, so each puff can grow from its own middle. -->
            <svg:g fill="#fff8e8"><svg:circle class="puff" r="14" /><svg:circle class="puff" r="14" /><svg:circle class="puff" r="14" /><svg:circle class="puff" r="14" /></svg:g>
            <svg:g transform="translate(94 118)">
              <svg:path d="M-62 -52q0-12 12-12h74q10 0 15 10l11 22v26h-112z" fill="#fff4dc" /><svg:path d="M-62 -34h112v28h-112z" fill="#e8483a" /><svg:path d="M-62 -14h112v8h-112z" fill="#c5342f" />
              <svg:path d="M-54 -56h24v18h-24zM-24 -56h24v18h-24zM6 -56h17q5 0 7 5l6 13H6z" fill="#2c5f86" /><svg:path d="M50 -32l22-22" stroke="#c5342f" stroke-width="5" stroke-linecap="round" />
              <svg:circle cx="-36" cy="-4" r="13" fill="#1b1838" /><svg:circle cx="-36" cy="-4" r="5.5" fill="#fff4dc" /><svg:circle cx="26" cy="-4" r="13" fill="#1b1838" /><svg:circle cx="26" cy="-4" r="5.5" fill="#fff4dc" />
            </svg:g>
            <svg:path d="M196 96l16 28h-32z" fill="#e8483a" stroke="#e8483a" stroke-width="5" stroke-linejoin="round" /><svg:path d="M196 104l9 16h-18z" fill="#fff4dc" />
          }
          @case ('idea') {
            <svg:rect width="224" height="144" fill="#221f52" /><svg:path d="M0 46 Q90 28 224 62 V144 H0 Z" fill="#332c72" /><svg:path d="M0 84 Q110 64 224 92 V144 H0 Z" fill="#503c8e" />
            <svg:g class="stars" fill="#ffe9b8"><svg:circle cx="14" cy="16" r="1.4" /><svg:circle cx="44" cy="40" r="1.8" /><svg:circle cx="62" cy="12" r="2.2" /><svg:circle cx="166" cy="14" r="1.4" /><svg:circle cx="190" cy="42" r="1.8" /><svg:circle cx="210" cy="18" r="2.2" /><svg:circle cx="22" cy="72" r="1.4" /><svg:circle cx="206" cy="76" r="1.8" /></svg:g>
            <svg:path d="M0 126 L40 100 L72 122 L150 102 L186 118 L224 98 V144 H0 Z" fill="#2c5f86" /><svg:path d="M0 136 Q70 122 130 131 T224 128 V144 H0 Z" fill="#16625f" />
            <svg:circle class="glow" cx="112" cy="47" r="64" fill="#ffd25e" opacity=".14" /><svg:circle class="glow inner" cx="112" cy="47" r="53" fill="#ffd25e" opacity=".22" />
            <svg:g transform="translate(112 52)">
              <!-- The balloon's panels, from the edges to the middle one, which lights up. -->
              <svg:path d="M0 -46C27 -46 43 -28 43 -6C43 14 22 26 13 40H-13C-22 26 -43 14 -43 -6C-43 -28 -27 -46 0 -46Z" fill="#f2703f" /><svg:path d="M0 -46C20.5 -46 32.7 -28 32.7 -6C32.7 14 16.7 26 9.9 40H-9.9C-16.7 26 -32.7 14 -32.7 -6C-32.7 -28 -20.5 -46 0 -46Z" fill="#ffc44d" /><svg:path d="M0 -46C12.7 -46 20.2 -28 20.2 -6C20.2 14 10.3 26 6.1 40H-6.1C-10.3 26 -20.2 14 -20.2 -6C-20.2 -28 -12.7 -46 0 -46Z" fill="#f2903f" /><svg:path class="lit-panel" d="M0 -46C8.1 -46 12.9 -28 12.9 -6C12.9 14 6.6 26 3.9 40H-3.9C-6.6 26 -12.9 14 -12.9 -6C-12.9 -28 -8.1 -46 0 -46Z" fill="#fff0b8" />
              <svg:path d="M-31 -27a34 34 0 0 1 14-13" fill="none" stroke="#fff4dc" stroke-width="4" stroke-linecap="round" opacity=".85" />
              <!-- The screw end of a bulb, as the balloon's collar. -->
              <svg:path d="M-13 42h26M-11 47h22" stroke="#fff4dc" stroke-width="4" stroke-linecap="round" />
              <svg:path d="M-12 48l3 18M12 48l-3 18M-4 48v18M4 48v18" stroke="#ffe9b8" stroke-width="1.6" />
              <svg:path d="M-13 66h26l-3 17q-10 3-20 0z" fill="#b5623a" /><svg:path d="M-11.5 72h23M-10.5 78h21M-5 67v16M5 67v16" stroke="#8a4328" stroke-width="1.6" /><svg:rect x="-15" y="63" width="30" height="5" rx="2.5" fill="#e0905a" />
            </svg:g>
          }
          @case ('other') {
            <svg:rect width="224" height="144" fill="#8fd0d6" /><svg:rect y="56" width="224" height="50" fill="#c4e6dc" />
            <!-- The same clouds twice, side by side, so they can drift round without a gap. -->
            <svg:g class="clouds" fill="#fff8e8"><svg:g transform="translate(0 0)"><svg:circle cx="40" cy="36" r="11" /><svg:circle cx="55" cy="30" r="15" /><svg:circle cx="71" cy="37" r="10" /><svg:rect x="34" y="36" width="44" height="11" rx="5.5" /><svg:circle cx="184" cy="50" r="9" /><svg:circle cx="196" cy="46" r="12" /><svg:rect x="176" y="49" width="38" height="9" rx="4.5" /></svg:g><svg:g transform="translate(-224 0)"><svg:circle cx="40" cy="36" r="11" /><svg:circle cx="55" cy="30" r="15" /><svg:circle cx="71" cy="37" r="10" /><svg:rect x="34" y="36" width="44" height="11" rx="5.5" /><svg:circle cx="184" cy="50" r="9" /><svg:circle cx="196" cy="46" r="12" /><svg:rect x="176" y="49" width="38" height="9" rx="4.5" /></svg:g></svg:g>
            <svg:path d="M0 104 Q50 72 116 94 T224 80 V144 H0 Z" fill="#5db39a" /><svg:path d="M0 126 Q90 98 224 122 V144 H0 Z" fill="#2b8573" />
            <svg:g transform="translate(112 126)">
              <svg:rect x="-27" y="-5" width="54" height="9" rx="2" fill="#221f52" /><svg:rect x="-23" y="-88" width="46" height="84" fill="#e8483a" /><svg:path d="M10 -88h13v84H10z" fill="#c5342f" />
              <svg:path d="M-28 -88q0-20 28-20t28 20z" fill="#e8483a" /><svg:rect x="-29" y="-91" width="58" height="8" rx="3" fill="#c5342f" /><svg:rect x="-15" y="-75" width="30" height="7" rx="2" fill="#221f52" />
              <svg:rect x="-13" y="-58" width="26" height="24" rx="2" fill="#fff4dc" /><svg:path d="M-8 -52h16M-8 -46h16M-8 -40h10" stroke="#c74a35" stroke-width="2" />
            </svg:g>
          }
        }
      </svg>
    </svg>
    <span class="grain" [style.background-image]="grain"></span>
  `,
  styles: `
    :host { position: relative; display: block; overflow: hidden; border-radius: 3px; }
    .card { display: block; width: 100%; }
    .grain { position: absolute; inset: 0; background-size: 40% auto; opacity: 0.13; }

    /* Standing still, the smoke is a frozen moment of the same animation. */
    .puff { animation: smoke 3.2s linear infinite paused; }
    .puff:nth-child(1) { animation-delay: -0.5s; }
    .puff:nth-child(2) { animation-delay: -1.3s; }
    .puff:nth-child(3) { animation-delay: -2.1s; }
    .puff:nth-child(4) { animation-delay: -2.9s; }
    .clouds { animation: drift 16s linear infinite paused; }
    .glow { transform-box: fill-box; transform-origin: center; animation: glow 1.3s ease-in-out infinite alternate paused; }
    .glow.inner { animation-delay: -0.4s; }
    .lit-panel { animation: light-up 0.65s ease-in-out infinite alternate paused; }
    .stars circle { animation: twinkle 0.9s ease-in-out infinite alternate paused; }
    .stars circle:nth-child(2n) { animation-delay: -0.5s; }
    :host(.moving) :is(.puff, .clouds, .glow, .lit-panel, .stars circle) { animation-play-state: running; }

    @keyframes smoke {
      0% { transform: translate(154px, 74px) scale(0.3); opacity: 0; }
      10% { opacity: 1; }
      65% { opacity: 0.95; }
      100% { transform: translate(216px, -8px) scale(1.5); opacity: 0; }
    }
    @keyframes drift { to { transform: translateX(224px); } }
    @keyframes glow { to { transform: scale(1.14); opacity: 0.3; } }
    @keyframes light-up { to { fill: #ffd76e; } }
    @keyframes twinkle { to { opacity: 0.25; } }
    @media (prefers-reduced-motion: reduce) {
      :host(.moving) :is(.puff, .clouds, .glow, .lit-panel, .stars circle) { animation-play-state: paused; }
    }
  `,
})
export class KindPostcard {
  readonly kind = input.required<FeedbackKind>();
  readonly isMoving = input(false);
  protected readonly grain = `url("${OLD_PRINT_GRAIN}")`;
}
