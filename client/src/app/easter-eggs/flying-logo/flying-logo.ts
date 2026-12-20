import { ChangeDetectionStrategy, Component, effect, type ElementRef, input, signal, viewChild } from '@angular/core';
import { prefersReducedMotion } from '../prefers-reduced-motion';
import { drawFlightPath, NOSE_ANGLE_DEGREES, PAPER_FOLD_STEPS } from './flight-plan';

const CLICKS_TO_TAKE_OFF = 5;
/** Waiting longer than this between clicks starts the count again. */
const LONGEST_PAUSE_BETWEEN_CLICKS_MS = 1500;
const FOLD_DURATION_MS = 800;
const FLIGHT_DURATION_MS = 3400;
const AIRPLANE_SCALE = 1.9;

/**
 * Easter egg: the header logo. Click it five times and it folds itself into a
 * paper airplane, loops across the screen and flies off. Then the logo returns.
 */
@Component({
  selector: 'pc-flying-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './flying-logo.html',
  styleUrl: './flying-logo.css',
})
export class FlyingLogo {
  readonly logoPath = input.required<string>();

  protected readonly isFlying = signal(false);

  private readonly logo = viewChild.required<ElementRef<HTMLElement>>('logo');
  private readonly airplane = viewChild<ElementRef<HTMLElement>>('airplane');
  private readonly paper = viewChild<ElementRef<HTMLElement>>('paper');
  private readonly creases = viewChild<ElementRef<SVGElement>>('creases');

  private clickCount = 0;
  private lastClickedAt = 0;

  constructor() {
    // The airplane only exists while flying, so take off as soon as it appears.
    effect(() => {
      const airplane = this.airplane()?.nativeElement;
      const paper = this.paper()?.nativeElement;
      const creases = this.creases()?.nativeElement;
      if (airplane && paper && creases) {
        this.foldPaper(paper, creases);
        this.flyAway(airplane);
      }
    });
  }

  protected countClick(): void {
    const isFirstClick = performance.now() - this.lastClickedAt > LONGEST_PAUSE_BETWEEN_CLICKS_MS;
    this.clickCount = isFirstClick ? 1 : this.clickCount + 1;
    this.lastClickedAt = performance.now();

    if (this.clickCount >= CLICKS_TO_TAKE_OFF && !this.isFlying() && !prefersReducedMotion()) {
      this.clickCount = 0;
      this.isFlying.set(true);
    }
  }

  private foldPaper(paper: HTMLElement, creases: SVGElement): void {
    const foldTiming: KeyframeAnimationOptions = { duration: FOLD_DURATION_MS, easing: 'ease-in-out', fill: 'both' };
    paper.animate({ clipPath: [...PAPER_FOLD_STEPS] }, foldTiming);
    // The airplane element is already turned to face its flight, so start turned back to look like the logo.
    paper.animate({ rotate: [`-${NOSE_ANGLE_DEGREES}deg`, '0deg'], scale: ['1', `${AIRPLANE_SCALE}`] }, foldTiming);
    creases.animate({ opacity: [0, 1] }, foldTiming);
  }

  private flyAway(airplane: HTMLElement): void {
    const logoBox = this.logo().nativeElement.getBoundingClientRect();
    const takeOffPoint = { x: logoBox.left + logoBox.width / 2, y: logoBox.top + logoBox.height / 2 };

    airplane.style.offsetPath = `path("${drawFlightPath(takeOffPoint, window.innerWidth, window.innerHeight)}")`;
    airplane.style.offsetRotate = `auto ${NOSE_ANGLE_DEGREES}deg`;

    const flight = airplane.animate(
      { offsetDistance: ['0%', '100%'] },
      { duration: FLIGHT_DURATION_MS, delay: FOLD_DURATION_MS, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'both' },
    );
    flight.onfinish = () => this.isFlying.set(false);
  }
}
