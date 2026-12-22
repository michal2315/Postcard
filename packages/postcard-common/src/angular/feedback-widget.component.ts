import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChild, type OnDestroy } from '@angular/core';
import {
  POSTCARD_COMMON_VERSION,
  environmentTier,
  type FeedbackContext,
  type FeedbackKind,
  type FeedbackReceipt,
  type FeedbackSubmission,
} from '../contract/index.js';
import { DEFAULT_TEXTS, POSTCARD_CONFIG } from './config.js';
import { ContextRecorder } from './context-recorder.js';
import { cssPath, describeElement, elementKind, elementLabel } from './describe-element.js';
import { boxOf, startElementPicker, type PickerBox } from './element-picker.js';
import { KindPostcard } from './kind-postcard/kind-postcard.component.js';
import { LogoStamps } from './logo-stamp/logo-stamps.js';
import type { Stamp } from './logo-stamp/stamp-drawing.js';
import { PostcardMonitor } from './postcard-monitor.js';
import { ThankYouPostcard } from './thank-you-postcard.component.js';

/** A part of the page the person pointed at, and what the form calls it. */
interface PickedPart {
  element: Element;
  kind: string;
  label: string;
}

type WidgetState = 'closed' | 'capturing' | 'open' | 'picking' | 'sending' | 'sent' | 'failed';

const KINDS: FeedbackKind[] = ['bug', 'idea', 'other'];

/** The form waits this long for the screenshot before opening. A slower one is still sent. */
const LONGEST_WAIT_TO_OPEN = 1500;
/** After this the feedback goes without a screenshot. */
const LONGEST_SCREENSHOT = 12_000;

/**
 * The feedback widget: a round button in the corner that opens a small postcard to write on. Sends the
 * message, a screenshot (when the app can take one) and the recent context to Postcard, which opens a
 * Jira issue for it. The form doesn't mention the screenshot or the context.
 *
 * Theme it with CSS variables on the element or any ancestor:
 * --postcard-accent, --postcard-accent-text, --postcard-surface, --postcard-text, --postcard-muted,
 * --postcard-border, --postcard-radius, --postcard-z-index.
 */
@Component({
  selector: 'postcard-feedback-widget',
  imports: [KindPostcard, ThankYouPostcard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.left]': "side() === 'left'",
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (state() === 'picking') {
      <div class="pick-hint" role="status" dir="rtl">{{ texts.pickHint }}</div>
      @for (box of pickedBoxes(); track $index) {
        <div class="pick-box already-picked" [style.top.px]="box.top" [style.left.px]="box.left" [style.width.px]="box.width" [style.height.px]="box.height"></div>
      }
    } @else if (state() === 'closed' || state() === 'capturing') {
      <button type="button" class="launcher" [class.busy]="state() === 'capturing'" (click)="open()" [title]="texts.title" [attr.aria-label]="texts.title">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
      </button>
    } @else {
      <section class="panel" role="dialog" dir="rtl" [attr.aria-label]="texts.title">
        <button type="button" class="close" (click)="close()" [attr.aria-label]="texts.close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
        </button>

        @if (state() === 'sent') {
          @if (stamp(); as stamp) {
            <postcard-thank-you-postcard [stamp]="stamp" />
          }
          <p class="done" role="status">{{ texts.thanks }} @if (receipt(); as sent) {<span class="key">{{ sent.issueKey }}</span>}</p>
        } @else {
          <h2>{{ texts.headings[selectedKind()] }}</h2>

          <div class="kinds" role="radiogroup" [attr.aria-label]="texts.title">
            @for (kind of kinds; track kind) {
              <button type="button" role="radio" [attr.aria-checked]="kind === selectedKind()" [class.selected]="kind === selectedKind()" (click)="selectedKind.set(kind)">
                <postcard-kind-postcard [kind]="kind" [isMoving]="kind === selectedKind()" />
                {{ texts.kinds[kind] }}
              </button>
            }
          </div>

          <textarea
            #messageBox
            rows="4"
            maxlength="5000"
            [placeholder]="texts.placeholders[selectedKind()]"
            [attr.aria-label]="texts.headings[selectedKind()]"
            [value]="message()"
            (input)="message.set(messageBox.value)"
            (keydown.control.enter)="send()"
          ></textarea>

          @if (state() === 'failed') {
            <p class="error" role="alert">{{ texts.failed }}</p>
          }

          <footer>
            @if (pickedParts().length) {
              <ul class="picked" [attr.aria-label]="texts.picked">
                @for (part of pickedParts(); track part.element) {
                  <li (mouseenter)="showOnPage(part)" (mouseleave)="highlight.set(null)">
                    <span class="part-kind">{{ part.kind }}</span>
                    @if (part.label) {<bdi class="part-label" [title]="part.label">{{ part.label }}</bdi>}
                    <button type="button" class="unpick" (click)="unpick(part)" [attr.aria-label]="texts.unpick + ': ' + part.kind + ' ' + part.label">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
                    </button>
                  </li>
                }
              </ul>
            }
            <button type="button" class="point" (click)="startPicking()">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="aimIcon" /></svg>
              @if (pickedParts().length) {
                {{ texts.pickAnother }}
              } @else {
                {{ texts.pickElement }}
                <span class="optional">{{ texts.optional }}</span>
              }
            </button>
            <div class="actions">
              <button type="button" class="cancel" (click)="close()">{{ texts.cancel }}</button>
              <button type="button" class="send" [disabled]="!canSend()" (click)="send()">
                {{ state() === 'sending' ? texts.sending : texts.send }}
              </button>
            </div>
          </footer>
        }
      </section>
    }
    @if (highlight(); as box) {
      <div class="pick-box" [style.top.px]="box.top" [style.left.px]="box.left" [style.width.px]="box.width" [style.height.px]="box.height"></div>
    }
  `,
  styles: `
    :host {
      --accent: var(--postcard-accent, #1c7ed6);
      --accent-text: var(--postcard-accent-text, #fff);
      --surface: var(--postcard-surface, #fffdf8);
      --text: var(--postcard-text, #1d2433);
      --muted: var(--postcard-muted, #667085);
      --border: var(--postcard-border, #e3ddd0);
      --radius: var(--postcard-radius, 16px);
      --soft-accent: color-mix(in srgb, var(--accent) 10%, var(--surface));
      position: fixed;
      inset-block-end: 20px;
      inset-inline-end: 20px;
      z-index: var(--postcard-z-index, 2147483000);
      font: inherit;
      color: var(--text);
    }
    :host(.left) { inset-inline-end: auto; inset-inline-start: 20px; }
    button { font: inherit; color: inherit; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    svg { display: block; flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

    .launcher {
      display: grid; place-items: center; width: 50px; height: 50px; padding: 0; border: 0; border-radius: 50%;
      background: var(--accent); color: var(--accent-text);
      box-shadow: 0 4px 14px rgb(0 0 0 / 0.2);
      transition: transform 0.18s ease, box-shadow 0.18s ease;
    }
    .launcher svg { width: 23px; height: 23px; transition: transform 0.25s cubic-bezier(0.3, 1.8, 0.5, 1); }
    .launcher:hover { transform: translateY(-3px); box-shadow: 0 8px 22px rgb(0 0 0 / 0.24); }
    .launcher:hover svg { transform: rotate(-10deg) scale(1.1); }
    .launcher.busy { cursor: progress; }
    .launcher.busy svg { animation: breathe 0.7s ease-in-out infinite alternate; }

    .panel {
      position: relative; box-sizing: border-box; width: 384px; max-height: calc(100vh - 40px); padding: 28px 22px 20px;
      display: flex; flex-direction: column; gap: 16px; overflow-wrap: anywhere;
      border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface);
      box-shadow: 0 16px 48px rgb(0 0 0 / 0.2);
      animation: open-panel 0.24s cubic-bezier(0.2, 1.3, 0.4, 1);
    }
    /* The striped edge of an airmail postcard, in the app's own colour. */
    .panel::before {
      content: ''; position: absolute; inset: 0 0 auto; height: 8px;
      border-radius: calc(var(--radius) - 1px) calc(var(--radius) - 1px) 0 0;
      background: repeating-linear-gradient(-55deg, var(--accent) 0 14px, var(--surface) 14px 22px, color-mix(in srgb, var(--accent) 38%, var(--surface)) 22px 36px, var(--surface) 36px 44px);
    }
    .close {
      position: absolute; inset-block-start: 14px; inset-inline-end: 8px; padding: 4px; border: 0; border-radius: 50%;
      background: none; color: var(--muted);
    }
    .close svg { width: 16px; height: 16px; }
    .close:hover { background: var(--soft-accent); color: var(--text); }

    h2 { margin: 0; padding-inline-end: 22px; font-size: 21px; font-weight: 700; line-height: 1.25; }

    .kinds { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .kinds button {
      display: grid; gap: 5px; padding: 7px 7px 5px; border: 2px solid transparent; border-radius: 12px; background: none;
      font-size: 14px; font-weight: 600; text-align: center; transition: border-color 0.15s ease, background 0.15s ease;
    }
    .kinds button.selected { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); }
    postcard-kind-postcard { box-shadow: 0 1px 4px rgb(0 0 0 / 0.28); transition: transform 0.2s cubic-bezier(0.3, 1.8, 0.5, 1); }
    .kinds button:hover postcard-kind-postcard { transform: rotate(-3deg) scale(1.05); }

    textarea {
      /* Grows with the text, up to a point. A browser without field-sizing keeps the first height and scrolls. */
      box-sizing: border-box; width: 100%; height: auto; min-height: 117px; max-height: 340px; field-sizing: content; resize: none; padding: 12px 14px;
      border: 1px solid var(--border); border-radius: 12px; background: color-mix(in srgb, var(--surface) 60%, #fff);
      font: inherit; font-size: 15px; line-height: 1.5; color: var(--text);
    }
    :is(textarea, .picked)::-webkit-scrollbar { width: 6px; }
    :is(textarea, .picked)::-webkit-scrollbar-button { display: none; }
    :is(textarea, .picked)::-webkit-scrollbar-track { margin-block: 8px; }
    :is(textarea, .picked)::-webkit-scrollbar-thumb { border-radius: 3px; background: color-mix(in srgb, var(--muted) 45%, transparent); }
    textarea::placeholder { color: var(--muted); opacity: 1; }
    textarea:focus { outline: 0; border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent); }
    .error { margin: 0; color: #c92a2a; font-size: 14px; }

    footer { display: flex; flex-direction: column; gap: 10px; }
    .point {
      display: flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 11px; border: 1px dashed var(--border); border-radius: 8px;
      background: none; font-size: 13px; font-weight: 600; transition: border-color 0.15s ease, background 0.15s ease;
    }
    .point:hover { border-color: var(--accent); background: var(--soft-accent); }
    .point svg { width: 15px; height: 15px; color: var(--accent); }
    .optional { color: var(--muted); font-weight: 400; }
    .picked { display: flex; flex-wrap: wrap; gap: 6px; max-height: clamp(30px, 100vh - 470px, 92px); margin: 0; padding: 0; overflow-y: auto; list-style: none; }
    .picked li {
      display: flex; align-items: center; gap: 5px; box-sizing: border-box; max-width: 100%; padding-block: 3px; padding-inline: 9px 4px;
      border-radius: 8px; background: var(--soft-accent); font-size: 13px;
    }
    .part-kind { flex: none; color: var(--muted); }
    .part-label { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
    .unpick { flex: none; padding: 3px; border: 0; border-radius: 6px; background: none; }
    .unpick:hover { background: color-mix(in srgb, var(--accent) 18%, transparent); }
    .unpick svg { width: 13px; height: 13px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; }
    .cancel { padding: 6px 14px; font-size: 14px; border: 1px solid var(--border); border-radius: 8px; background: none; font-weight: 600; transition: background 0.15s ease; }
    .cancel:hover { background: var(--soft-accent); }
    .send {
      min-width: 76px; padding: 7px 16px; font-size: 14px; border: 0; border-radius: 8px; background: var(--accent); color: var(--accent-text);
      font-weight: 700; transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .send:hover:not(:disabled) { transform: translateY(-2px); }
    .send:disabled { opacity: 0.4; cursor: default; }

    .done { margin: 0; text-align: center; font-size: 18px; font-weight: 700; }
    .key { display: block; margin-top: 2px; color: var(--muted); font-size: 13px; font-weight: 400; }

    .pick-hint {
      position: fixed; inset-block-start: 16px; left: 50%; transform: translateX(-50%); pointer-events: none;
      padding: 9px 18px; border-radius: 999px; background: var(--text); color: var(--surface); font-size: 14px;
      box-shadow: 0 6px 20px rgb(0 0 0 / 0.25);
    }
    .pick-box {
      position: fixed; pointer-events: none; box-sizing: border-box; border: 2px solid var(--accent); border-radius: 6px;
      background: color-mix(in srgb, var(--accent) 12%, transparent); transition: all 0.06s linear;
    }

    .pick-box.already-picked { border-style: dashed; }

    @keyframes open-panel { from { opacity: 0; transform: translateY(16px) scale(0.96); } }
    @keyframes breathe { to { opacity: 0.4; transform: scale(0.85); } }
    @media (prefers-reduced-motion: reduce) {
      .panel, .launcher.busy svg { animation: none; }
      button, .launcher svg, .pick-box, postcard-kind-postcard { transition: none; }
    }
  `,
})
export class PostcardFeedbackWidget implements OnDestroy {
  /** Which corner the button sits in. */
  readonly side = input<'right' | 'left'>('right');

  private readonly config = inject(POSTCARD_CONFIG);
  private readonly recorder = inject(ContextRecorder);
  private readonly monitor = inject(PostcardMonitor);
  private readonly logoStamps = inject(LogoStamps);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly messageBox = viewChild<ElementRef<HTMLTextAreaElement>>('messageBox');

  protected readonly texts = {
    ...DEFAULT_TEXTS,
    ...this.config.texts,
    kinds: { ...DEFAULT_TEXTS.kinds, ...this.config.texts?.kinds },
    headings: { ...DEFAULT_TEXTS.headings, ...this.config.texts?.headings },
    placeholders: { ...DEFAULT_TEXTS.placeholders, ...this.config.texts?.placeholders },
    elementKinds: { ...DEFAULT_TEXTS.elementKinds, ...this.config.texts?.elementKinds },
  };
  protected readonly kinds = KINDS;
  protected readonly aimIcon = 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 2v6M12 16v6M2 12h6M16 12h6';
  protected readonly state = signal<WidgetState>('closed');
  protected readonly selectedKind = signal<FeedbackKind>('bug');
  protected readonly message = signal('');
  protected readonly pickedParts = signal<PickedPart[]>([]);
  /** Outlines around what's already picked, while picking more. */
  protected readonly pickedBoxes = signal<PickerBox[]>([]);
  protected readonly highlight = signal<PickerBox | null>(null);
  protected readonly receipt = signal<FeedbackReceipt | null>(null);
  /** The app's stamp for the thank-you postcard, once it's ready. */
  protected readonly stamp = signal<Stamp | null>(null);
  protected readonly canSend = computed(() => this.message().trim().length > 0 && this.state() !== 'sending');

  private screenshot: Promise<string | null> = Promise.resolve(null);
  private stopPicker?: () => void;
  private closeTimer?: ReturnType<typeof setTimeout>;

  protected async open(): Promise<void> {
    if (this.state() !== 'closed') return;
    // The screenshot is taken before the form opens, so it shows the page as it was.
    this.state.set('capturing');
    this.screenshot = this.takeScreenshot();
    void this.prepareStamp();
    await Promise.race([this.screenshot, wait(LONGEST_WAIT_TO_OPEN)]);
    this.showForm();
  }

  private showForm(): void {
    this.state.set('open');
    setTimeout(() => this.messageBox()?.nativeElement.focus());
  }

  /** Never holds up the feedback: when it fails or takes too long, the message goes without it. */
  private async takeScreenshot(): Promise<string | null> {
    if (!this.config.captureScreenshot) return null;
    try {
      return await Promise.race([this.config.captureScreenshot(), wait(LONGEST_SCREENSHOT).then(() => null)]);
    } catch {
      return null;
    }
  }

  /** Made while the person is typing, so it's ready when they send. It's only decoration: without it there's still the thanks. */
  private async prepareStamp(): Promise<void> {
    if (!this.config.logoUrl || this.stamp()) return;
    try {
      const stamp = await this.logoStamps.createStamp(this.config.logoUrl);
      // Too late to start the animation once the thanks is showing. The next time it's there.
      if (this.state() !== 'sent') this.stamp.set(stamp);
    } catch {
      this.stamp.set(null);
    }
  }

  /** Closing before sending keeps what was written, for when they come back. */
  protected close(): void {
    clearTimeout(this.closeTimer);
    if (this.state() === 'sent') {
      this.message.set('');
      this.selectedKind.set('bug');
    }
    this.state.set('closed');
    this.pickedParts.set([]);
    this.highlight.set(null);
    this.receipt.set(null);
  }

  protected onEscape(): void {
    if (this.state() === 'picking') this.finishPicking();
    else if (this.state() === 'open' || this.state() === 'failed' || this.state() === 'sent') this.close();
  }

  protected startPicking(): void {
    this.state.set('picking');
    this.outlinePickedParts();
    this.stopPicker = startElementPicker({
      isIgnored: (element) => this.host.nativeElement.contains(element),
      onHover: (box) => {
        this.highlight.set(box);
        this.outlinePickedParts();
      },
      onPick: (element) => {
        this.addPart(element);
        this.finishPicking();
      },
    });
  }

  private addPart(element: Element): void {
    if (this.pickedParts().some((part) => part.element === element)) return;
    const { elementKinds } = this.texts;
    this.pickedParts.update((parts) => [...parts, { element, kind: elementKinds[elementKind(element)] ?? elementKinds['part'] ?? '', label: elementLabel(element) }]);
  }

  protected unpick(part: PickedPart): void {
    this.pickedParts.update((parts) => parts.filter((other) => other !== part));
    this.highlight.set(null);
  }

  /** Outlines a picked part on the page while the mouse is over its name in the form. */
  protected showOnPage(part: PickedPart): void {
    this.highlight.set(part.element.isConnected ? boxOf(part.element) : null);
  }

  /** Measured again on every move, as the page may have scrolled. */
  private outlinePickedParts(): void {
    this.pickedBoxes.set(this.pickedParts().filter((part) => part.element.isConnected).map((part) => boxOf(part.element)));
  }

  private finishPicking(): void {
    this.stopPicker?.();
    this.stopPicker = undefined;
    this.highlight.set(null);
    this.showForm();
  }

  protected async send(): Promise<void> {
    if (!this.canSend()) return;
    const user = this.monitor.user();
    if (!user) {
      this.state.set('failed');
      return;
    }
    this.state.set('sending');
    const context = this.recorder.snapshot(this.pickedParts().map(({ element }) => ({ summary: describeElement(element), cssPath: cssPath(element) })));
    const screenshot = await this.screenshot;
    const submission: FeedbackSubmission = {
      project: this.config.project,
      component: this.config.component ?? 'web',
      environment: this.config.environment,
      environmentTier: environmentTier(this.config.environment),
      ...(this.config.release ? { release: this.config.release } : {}),
      kind: this.selectedKind(),
      message: this.message().trim(),
      user,
      ...(screenshot ? { screenshot } : {}),
      context,
      postcardVersion: POSTCARD_COMMON_VERSION,
    };
    try {
      const response = await fetch(`${this.config.postcardUrl.replace(/\/$/, '')}/api/feedback`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(submission),
      });
      if (!response.ok) throw new Error(`Postcard answered ${response.status}`);
      const receipt = (await response.json()) as FeedbackReceipt;
      this.receipt.set(receipt);
      this.state.set('sent');
      this.monitor.feedbackSubmitted(submission.kind, receipt.issueKey);
      this.closeTimer = setTimeout(() => this.close(), this.stamp() ? 6800 : 4000);
    } catch {
      this.state.set('failed');
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.closeTimer);
    this.stopPicker?.();
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
