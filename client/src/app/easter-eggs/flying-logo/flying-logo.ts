import { ChangeDetectionStrategy, Component, computed, effect, type ElementRef, input, signal, viewChild } from '@angular/core';
import { prefersReducedMotion } from '../prefers-reduced-motion';
import { drawFlightPath, NOSE_ANGLE_DEGREES, PAPER_FOLD_STEPS } from './flight-plan';
import { advance, flap, type PaperPlaneGame, planeTilt, type Screen, startGame, startOver } from './paper-plane-game';
import { drawPostboxes } from './postbox-drawing';

const CLICKS_TO_TAKE_OFF = 5;
/** Waiting longer than this between clicks starts the count again. */
const LONGEST_PAUSE_BETWEEN_CLICKS_MS = 1500;
const FOLD_DURATION_MS = 800;
const FLIGHT_DURATION_MS = 3400;
const AIRPLANE_SCALE = 1.9;
const AIRPLANE_HALF_SIZE = 18;
/** After a crash, ignore the flap key this long, so a last frantic flap does not start a new game. */
const PAUSE_BEFORE_RESTART_MS = 600;
/** A long pause (a background tab, a slow frame) moves the game on by this much at most. */
const LONGEST_FRAME_SECONDS = 1 / 30;
const BEST_SCORE_KEY = 'postcard.paperPlane.bestScore';

/** parked: the logo sits in the header. flying: the airplane loops across the screen. playing: the game. */
type Mode = 'parked' | 'flying' | 'playing';

/**
 * Easter egg: the header logo. Click it five times and it folds itself into a
 * paper airplane, loops across the screen and flies off. Then the logo returns.
 * Press Space while it flies to take control: it becomes a game of flapping
 * between postboxes, until it crashes and you land it.
 */
@Component({
  selector: 'pc-flying-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './flying-logo.html',
  styleUrl: './flying-logo.css',
  host: { '(document:keydown)': 'pressKey($event)' },
})
export class FlyingLogo {
  readonly logoPath = input.required<string>();

  private readonly mode = signal<Mode>('parked');
  protected readonly isAway = computed(() => this.mode() !== 'parked');
  protected readonly isPlaying = computed(() => this.mode() === 'playing');
  protected readonly score = signal(0);
  protected readonly bestScore = signal(readBestScore());
  protected readonly hasCrashed = signal(false);

  private readonly logo = viewChild.required<ElementRef<HTMLElement>>('logo');
  private readonly airplane = viewChild<ElementRef<HTMLElement>>('airplane');
  private readonly paper = viewChild<ElementRef<HTMLElement>>('paper');
  private readonly creases = viewChild<ElementRef<SVGElement>>('creases');
  private readonly sky = viewChild<ElementRef<HTMLCanvasElement>>('sky');

  private clickCount = 0;
  private lastClickedAt = 0;
  private flight: Animation | undefined;
  private game: PaperPlaneGame | undefined;
  private crashedAt = 0;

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

    // The game's canvas only exists while playing, so run the game for as long as it is there.
    effect((onCleanup) => {
      const canvas = this.sky()?.nativeElement;
      if (!canvas) {
        return;
      }
      let lastFrameAt = performance.now();
      let frameRequest = 0;
      const playFrame = (now: number) => {
        this.playFrame(canvas, Math.min((now - lastFrameAt) / 1000, LONGEST_FRAME_SECONDS));
        lastFrameAt = now;
        frameRequest = requestAnimationFrame(playFrame);
      };
      frameRequest = requestAnimationFrame(playFrame);
      onCleanup(() => cancelAnimationFrame(frameRequest));
    });
  }

  protected countClick(): void {
    const isFirstClick = performance.now() - this.lastClickedAt > LONGEST_PAUSE_BETWEEN_CLICKS_MS;
    this.clickCount = isFirstClick ? 1 : this.clickCount + 1;
    this.lastClickedAt = performance.now();

    if (this.clickCount >= CLICKS_TO_TAKE_OFF && this.mode() === 'parked' && !prefersReducedMotion()) {
      this.clickCount = 0;
      this.mode.set('flying');
    }
  }

  protected pressKey(event: KeyboardEvent): void {
    const mode = this.mode();
    if (mode === 'playing' && event.key === 'Escape') {
      this.land();
      return;
    }
    const isFlapKey = event.code === 'Space' || (mode === 'playing' && event.key === 'ArrowUp');
    if (mode === 'parked' || !isFlapKey) {
      return;
    }
    // Space would otherwise scroll the page or press whatever button has focus.
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    if (mode === 'flying') {
      this.takeControl();
    } else {
      this.flapOrStartOver();
    }
  }

  protected flapOrStartOver(): void {
    if (!this.game) {
      return;
    }
    if (!this.game.crashed) {
      flap(this.game);
    } else if (performance.now() - this.crashedAt > PAUSE_BEFORE_RESTART_MS) {
      this.startOver();
    }
  }

  protected startOver(): void {
    this.game = startOver(currentScreen());
    this.score.set(0);
    this.hasCrashed.set(false);
  }

  protected land(): void {
    this.game = undefined;
    this.hasCrashed.set(false);
    this.score.set(0);
    this.mode.set('parked');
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

    this.flight = airplane.animate(
      { offsetDistance: ['0%', '100%'] },
      { duration: FLIGHT_DURATION_MS, delay: FOLD_DURATION_MS, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'both' },
    );
    this.flight.onfinish = () => this.mode.set('parked');
  }

  /** Catches the airplane wherever it is on its flight path and hands it to the player. */
  private takeControl(): void {
    const airplane = this.airplane()?.nativeElement;
    if (!airplane) {
      return;
    }
    // If Space comes while the paper is still folding, finish folding at once.
    this.paper()?.nativeElement.getAnimations().forEach((fold) => fold.finish());
    this.creases()?.nativeElement.getAnimations().forEach((fold) => fold.finish());

    const box = airplane.getBoundingClientRect();
    this.flight?.cancel();
    airplane.style.offsetPath = 'none';
    this.game = startGame(box.left + box.width / 2, box.top + box.height / 2, currentScreen());
    this.score.set(0);
    this.hasCrashed.set(false);
    this.mode.set('playing');
  }

  private playFrame(canvas: HTMLCanvasElement, seconds: number): void {
    const game = this.game;
    const airplane = this.airplane()?.nativeElement;
    if (!game || !airplane) {
      return;
    }
    const screen = currentScreen();
    const wasCrashed = game.crashed;
    advance(game, seconds, screen);
    if (game.crashed && !wasCrashed) {
      this.crash(game.score);
    }
    this.score.set(game.score);

    drawPostboxes(canvas, game.postboxes, screen);
    airplane.style.transform =
      `translate(${game.planeX - AIRPLANE_HALF_SIZE}px, ${game.planeY - AIRPLANE_HALF_SIZE}px) ` +
      `rotate(${NOSE_ANGLE_DEGREES + planeTilt(game)}deg)`;
  }

  private crash(score: number): void {
    this.crashedAt = performance.now();
    this.hasCrashed.set(true);
    if (score > this.bestScore()) {
      this.bestScore.set(score);
      saveBestScore(score);
    }
  }
}

function currentScreen(): Screen {
  return { width: window.innerWidth, height: window.innerHeight };
}

function readBestScore(): number {
  try {
    return Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    localStorage.setItem(BEST_SCORE_KEY, String(score));
  } catch {
    // Storage can be turned off; the best score then lasts until the page reloads.
  }
}
