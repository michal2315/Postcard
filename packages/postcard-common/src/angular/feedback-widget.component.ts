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
import { cssPath, describeElement } from './describe-element.js';
import { PostcardMonitor } from './postcard-monitor.js';

type WidgetState = 'closed' | 'capturing' | 'open' | 'picking' | 'sending' | 'sent' | 'failed';

const KINDS: FeedbackKind[] = ['bug', 'confusing', 'idea', 'other'];

/**
 * The feedback widget: a small button in the corner that opens a form. Sends the message, a
 * screenshot (when the app can take one and the user keeps it) and the recent context to Postcard,
 * which opens a Jira issue for it.
 *
 * Theme it with CSS variables on the element or any ancestor:
 * --postcard-accent, --postcard-accent-text, --postcard-surface, --postcard-text, --postcard-muted,
 * --postcard-border, --postcard-radius, --postcard-z-index.
 */
@Component({
  selector: 'postcard-feedback-widget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.left]': "side() === 'left'",
    '[class.hidden]': "state() === 'capturing'",
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (state() === 'picking') {
      <div class="pick-hint" role="status">{{ texts.pickHint }}</div>
      @if (highlight(); as box) {
        <div class="pick-box" [style.top.px]="box.top" [style.left.px]="box.left" [style.width.px]="box.width" [style.height.px]="box.height"></div>
      }
    } @else if (state() === 'closed' || state() === 'capturing') {
      <button type="button" class="launcher" (click)="open()" [attr.aria-label]="texts.title">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
        <span>{{ texts.button }}</span>
      </button>
    } @else {
      <section class="panel" role="dialog" aria-labelledby="postcard-feedback-title">
        <header>
          <h2 id="postcard-feedback-title">{{ texts.title }}</h2>
          <button type="button" class="icon" (click)="close()" [attr.aria-label]="texts.cancel">×</button>
        </header>

        @if (state() === 'sent') {
          <p class="done" role="status">{{ texts.thanks }}@if (receipt(); as sent) { <span class="key">({{ sent.issueKey }})</span>}</p>
        } @else {
          <div class="kinds" role="radiogroup">
            @for (kind of kinds; track kind) {
              <button type="button" role="radio" [attr.aria-checked]="kind === selectedKind()" [class.selected]="kind === selectedKind()" (click)="selectedKind.set(kind)">
                {{ texts.kinds[kind] }}
              </button>
            }
          </div>

          <textarea #messageBox rows="5" maxlength="5000" [placeholder]="texts.placeholder" [value]="message()" (input)="message.set(messageBox.value)"></textarea>

          <div class="row">
            <button type="button" class="link" (click)="startPicking()">{{ texts.pickElement }}</button>
            @if (picked(); as element) {
              <span class="picked" [title]="element.cssPath">{{ texts.picked }} {{ element.summary }}</span>
              <button type="button" class="icon small" (click)="picked.set(null)" aria-label="Clear">×</button>
            }
          </div>

          @if (screenshot(); as image) {
            <label class="screenshot">
              <input type="checkbox" [checked]="keepScreenshot()" (change)="keepScreenshot.set(!keepScreenshot())" />
              <span>{{ texts.includeScreenshot }}</span>
              <img [src]="image" alt="" [class.off]="!keepScreenshot()" />
            </label>
          }

          <p class="privacy">{{ texts.privacy }}</p>
          @if (state() === 'failed') {
            <p class="error" role="alert">{{ texts.failed }}</p>
          }

          <footer>
            <button type="button" class="secondary" (click)="close()">{{ texts.cancel }}</button>
            <button type="button" class="primary" [disabled]="!canSend()" (click)="send()">
              {{ state() === 'sending' ? texts.sending : texts.send }}
            </button>
          </footer>
        }
      </section>
    }
  `,
  styles: `
    :host {
      --accent: var(--postcard-accent, #1c7ed6);
      --accent-text: var(--postcard-accent-text, #fff);
      --surface: var(--postcard-surface, #fff);
      --text: var(--postcard-text, #1d2433);
      --muted: var(--postcard-muted, #667085);
      --border: var(--postcard-border, #d9dee7);
      --radius: var(--postcard-radius, 12px);
      position: fixed;
      inset-block-end: 20px;
      inset-inline-end: 20px;
      z-index: var(--postcard-z-index, 2147483000);
      font: inherit;
      color: var(--text);
    }
    :host(.left) { inset-inline-end: auto; inset-inline-start: 20px; }
    :host(.hidden) { visibility: hidden; }
    button { font: inherit; cursor: pointer; }
    .launcher {
      display: flex; align-items: center; gap: 6px;
      padding: 9px 14px; border: 0; border-radius: 999px;
      background: var(--accent); color: var(--accent-text);
      box-shadow: 0 4px 14px rgb(0 0 0 / 0.18);
      font-weight: 600;
    }
    .launcher svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
    .panel {
      width: min(360px, calc(100vw - 40px));
      display: flex; flex-direction: column; gap: 12px;
      padding: 16px; border: 1px solid var(--border); border-radius: var(--radius);
      background: var(--surface); box-shadow: 0 12px 40px rgb(0 0 0 / 0.2);
    }
    header { display: flex; align-items: center; justify-content: space-between; }
    h2 { margin: 0; font-size: 1.05em; }
    .icon { border: 0; background: none; color: var(--muted); font-size: 20px; line-height: 1; padding: 2px 6px; border-radius: 6px; }
    .icon.small { font-size: 16px; }
    .icon:hover { background: rgb(0 0 0 / 0.06); }
    .kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .kinds button { padding: 7px 8px; border: 1px solid var(--border); border-radius: 8px; background: none; color: var(--text); }
    .kinds button.selected { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); font-weight: 600; }
    textarea {
      box-sizing: border-box; width: 100%; resize: vertical; min-height: 90px;
      padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px;
      font: inherit; color: var(--text); background: var(--surface);
    }
    textarea:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .row { display: flex; align-items: center; gap: 6px; min-height: 24px; font-size: 0.9em; }
    .link { flex-shrink: 0; white-space: nowrap; border: 0; background: none; padding: 0; color: var(--accent); text-decoration: underline; }
    .picked { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .screenshot { display: grid; grid-template-columns: auto 1fr; gap: 6px 8px; align-items: center; font-size: 0.9em; }
    .screenshot img { grid-column: 1 / -1; width: 100%; max-height: 140px; object-fit: cover; object-position: top; border: 1px solid var(--border); border-radius: 6px; }
    .screenshot img.off { opacity: 0.35; }
    .privacy { margin: 0; color: var(--muted); font-size: 0.8em; line-height: 1.4; }
    .error { margin: 0; color: #c92a2a; font-size: 0.9em; }
    .done { margin: 4px 0; }
    .key { color: var(--muted); margin-inline-start: 4px; }
    footer { display: flex; justify-content: flex-end; gap: 8px; }
    .primary, .secondary { padding: 8px 14px; border-radius: 8px; }
    .primary { border: 0; background: var(--accent); color: var(--accent-text); font-weight: 600; }
    .primary:disabled { opacity: 0.5; cursor: default; }
    .secondary { border: 1px solid var(--border); background: none; color: var(--text); }
    .pick-hint {
      position: fixed; inset-block-start: 16px; inset-inline-start: 50%; transform: translateX(-50%);
      padding: 8px 14px; border-radius: 999px; background: var(--text); color: var(--surface); font-size: 0.9em;
    }
    .pick-box {
      position: fixed; pointer-events: none;
      border: 2px solid var(--accent); border-radius: 4px;
      background: color-mix(in srgb, var(--accent) 12%, transparent);
    }
  `,
})
export class PostcardFeedbackWidget implements OnDestroy {
  /** Which corner the button sits in. */
  readonly side = input<'right' | 'left'>('right');

  private readonly config = inject(POSTCARD_CONFIG);
  private readonly recorder = inject(ContextRecorder);
  private readonly monitor = inject(PostcardMonitor);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly messageBox = viewChild<ElementRef<HTMLTextAreaElement>>('messageBox');

  protected readonly texts = { ...DEFAULT_TEXTS, ...this.config.texts, kinds: { ...DEFAULT_TEXTS.kinds, ...this.config.texts?.kinds } };
  protected readonly kinds = KINDS;
  protected readonly state = signal<WidgetState>('closed');
  protected readonly selectedKind = signal<FeedbackKind>('bug');
  protected readonly message = signal('');
  protected readonly screenshot = signal<string | null>(null);
  protected readonly keepScreenshot = signal(true);
  protected readonly picked = signal<FeedbackContext['pickedElement']>(null);
  protected readonly highlight = signal<{ top: number; left: number; width: number; height: number } | null>(null);
  protected readonly receipt = signal<FeedbackReceipt | null>(null);
  protected readonly canSend = computed(() => this.message().trim().length > 0 && this.state() !== 'sending');

  private stopPicking?: () => void;
  private closeTimer?: ReturnType<typeof setTimeout>;

  protected async open(): Promise<void> {
    // The screenshot is taken before the form opens, so the form isn't in it.
    if (this.config.captureScreenshot) {
      this.state.set('capturing');
      await new Promise((resolve) => requestAnimationFrame(resolve));
      try {
        this.screenshot.set(await this.config.captureScreenshot());
      } catch {
        this.screenshot.set(null);
      }
    }
    this.state.set('open');
    setTimeout(() => this.messageBox()?.nativeElement.focus());
  }

  protected close(): void {
    clearTimeout(this.closeTimer);
    this.stopPicking?.();
    this.state.set('closed');
    this.message.set('');
    this.selectedKind.set('bug');
    this.screenshot.set(null);
    this.keepScreenshot.set(true);
    this.picked.set(null);
    this.receipt.set(null);
  }

  protected onEscape(): void {
    if (this.state() === 'picking') this.stopPicking?.();
    else if (this.state() !== 'closed' && this.state() !== 'sending') this.close();
  }

  protected startPicking(): void {
    this.state.set('picking');
    const target = (event: Event) => (event.target instanceof Element && !this.host.nativeElement.contains(event.target) ? event.target : null);
    const onMove = (event: PointerEvent) => {
      const element = target(event);
      const box = element?.getBoundingClientRect();
      this.highlight.set(box ? { top: box.top, left: box.left, width: box.width, height: box.height } : null);
    };
    const onClick = (event: MouseEvent) => {
      const element = target(event);
      if (!element) return;
      event.preventDefault();
      event.stopPropagation();
      this.picked.set({ summary: describeElement(element), cssPath: cssPath(element) });
      this.stopPicking?.();
    };
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('click', onClick, true);
    this.stopPicking = () => {
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('click', onClick, true);
      this.highlight.set(null);
      this.stopPicking = undefined;
      if (this.state() === 'picking') this.state.set('open');
    };
  }

  protected async send(): Promise<void> {
    const user = this.monitor.user();
    if (!this.canSend() || !user) {
      if (!user) this.state.set('failed');
      return;
    }
    this.state.set('sending');
    const submission: FeedbackSubmission = {
      project: this.config.project,
      component: this.config.component ?? 'web',
      environment: this.config.environment,
      environmentTier: environmentTier(this.config.environment),
      ...(this.config.release ? { release: this.config.release } : {}),
      kind: this.selectedKind(),
      message: this.message().trim(),
      user,
      ...(this.screenshot() && this.keepScreenshot() ? { screenshot: this.screenshot()! } : {}),
      context: this.recorder.snapshot(this.picked()),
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
      this.closeTimer = setTimeout(() => this.close(), 4000);
    } catch {
      this.state.set('failed');
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.closeTimer);
    this.stopPicking?.();
  }
}
