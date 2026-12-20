import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import type { AlertsProblem, AlertsStageId } from '@postcard/shared';
import { Icon } from '../../shared/icon/icon';
import type { IconName } from '../../shared/icon/icon-paths';
import { ScrollFade } from '../../shared/scroll-fade';
import { ExactTimePipe, RelativeTimePipe } from '../../shared/time-formatting';
import { OccurrenceChart, type DayCount } from '../errors/error-detail/occurrence-chart';

/** Where in the pipeline a problem came from, in plain words. */
const STAGE_LABELS: Record<AlertsStageId, string> = {
  queue: 'RabbitMQ queue',
  deadletter: 'Dead letters',
  matcher: 'Alerts server',
  notifications: 'Notifications (Mongo)',
  email: 'Email',
  cache: 'Redis rules cache',
};

/** The same problem happening again and again, as one row. */
interface ProblemGroup {
  key: string;
  stage: AlertsStageId;
  severity: AlertsProblem['severity'];
  message: string;
  /** Every time, newest first. */
  occurrences: AlertsProblem[];
  total: number;
  firstAt: string;
  lastAt: string;
}

function localDay(time: string): string {
  return new Date(time).toLocaleDateString('sv');
}

/**
 * The alerts pipeline's problems on a full page, laid out like the errors page: the problems
 * grouped on the left, the one picked on the right with how often it happened and every time.
 */
@Component({
  selector: 'pc-problems-explorer',
  imports: [Icon, ScrollFade, OccurrenceChart, RelativeTimePipe, ExactTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closed.emit()',
    '(keydown.arrowdown)': 'move(1, $event)',
    '(keydown.arrowup)': 'move(-1, $event)',
  },
  template: `
    <header class="explorer-header">
      <h2>Alerts Errors</h2>
      <span class="muted">{{ groups().length }} kinds · {{ totalCount() }} in all</span>
      <button type="button" class="icon-button collapse" title="Back to the alerts page (Esc)" aria-label="Close" (click)="closed.emit()">
        <pc-icon name="collapse" [size]="16" />
      </button>
    </header>

    <div class="explorer-body">
      <div class="list-frame scroll-shadows" [class.shadow-top]="listFade.canScrollUp()" [class.shadow-bottom]="listFade.canScrollDown()">
        <div class="list" role="listbox" aria-label="Alerts errors" pcScrollFade #listFade="pcScrollFade">
          @for (group of groups(); track group.key) {
            <button type="button" role="option" class="row" [class.selected]="group.key === selectedKey()" [attr.aria-selected]="group.key === selectedKey()"
              (click)="selectedKey.set(group.key)">
              <span class="row-icon" [style.color]="severityColor(group.severity)"><pc-icon [name]="stageIcons()[group.stage]" [size]="15" /></span>
              <span class="row-main">
                <span class="row-title">{{ group.message }}</span>
                <span class="row-meta">{{ stageLabels[group.stage] }} · {{ group.lastAt | relativeTime }}</span>
              </span>
              <span class="row-count">×{{ group.total }}</span>
            </button>
          } @empty {
            <p class="muted empty">No errors in these dates.</p>
          }
        </div>
      </div>

      @if (selectedGroup(); as group) {
        <div class="detail-frame scroll-shadows" [class.shadow-top]="detailFade.canScrollUp()" [class.shadow-bottom]="detailFade.canScrollDown()">
          <div class="detail" pcScrollFade #detailFade="pcScrollFade">
            <div class="headline">
              <span class="row-icon" [style.color]="severityColor(group.severity)"><pc-icon [name]="stageIcons()[group.stage]" [size]="18" /></span>
              <h3 class="title">{{ group.message }}</h3>
            </div>
            <div class="byline">
              {{ stageLabels[group.stage] }} ·
              <span [style.color]="severityColor(group.severity)">{{ group.severity === 'error' ? 'Error' : 'Warning' }}</span>
            </div>

            <dl class="stats">
              <div><dt>Times</dt><dd>{{ group.total }}</dd></div>
              <div><dt>First seen</dt><dd [title]="group.firstAt | exactTime">{{ group.firstAt | relativeTime }}</dd></div>
              <div><dt>Last seen</dt><dd [title]="group.lastAt | exactTime">{{ group.lastAt | relativeTime }}</dd></div>
            </dl>

            <section class="card section">
              <h4 class="section-title">Times per day</h4>
              <pc-occurrence-chart [days]="dayCounts()" [color]="severityColor(group.severity)" />
            </section>

            <section class="card section">
              <h4 class="section-title">Every time</h4>
              <table class="times">
                <thead><tr><th>When</th><th>Ago</th><th>Times</th></tr></thead>
                <tbody>
                  @for (occurrence of group.occurrences; track occurrence.id) {
                    <tr>
                      <td>{{ occurrence.at | exactTime }}</td>
                      <td class="muted">{{ occurrence.at | relativeTime }}</td>
                      <td>{{ occurrence.count }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </section>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; }
    .explorer-header { flex: none; display: flex; align-items: baseline; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--line); }
    .explorer-header h2 { margin: 0; font-size: 16px; }
    .explorer-header .muted { font-size: 12px; }
    .collapse { margin-left: auto; align-self: center; }

    .explorer-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 460px minmax(0, 1fr); }
    .list-frame, .detail-frame { min-height: 0; display: flex; flex-direction: column; }
    .list-frame { border-right: 1px solid var(--line); }
    .list, .detail { flex: 1; min-height: 0; }

    .row {
      width: 100%; display: flex; align-items: flex-start; gap: 10px; padding: 12px 16px; border: 0; border-bottom: 1px solid var(--line);
      border-left: 3px solid transparent; background: transparent; text-align: left; color: var(--navy);
    }
    .row:hover { background: var(--background); }
    .row.selected { background: var(--theme-accent-soft); border-left-color: var(--theme-accent); }
    .row-icon { display: inline-flex; flex: none; margin-top: 1px; }
    .row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .row-title { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
    .row-meta { font-size: 12px; color: var(--gray); }
    .row-count { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .empty { padding: 16px; font-size: 13px; }

    .detail { padding: 20px 24px; }
    .headline { display: flex; align-items: center; gap: 10px; }
    .title { margin: 0; font-size: 19px; line-height: 1.35; overflow-wrap: anywhere; }
    .byline { margin: 6px 0 0 28px; font-size: 12px; color: var(--gray); }
    .stats { display: flex; gap: 36px; margin: 18px 0 16px; padding: 12px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
    .stats dt { font-size: 12px; color: var(--gray); }
    .stats dd { margin: 2px 0 0; font-size: 16px; font-weight: 600; }
    .section { padding: 14px 16px; margin-bottom: 14px; }
    .section-title { margin: 0 0 12px; font-size: 14px; }
    .section pc-occurrence-chart { margin-top: 20px; }
    .times { width: 100%; border-collapse: collapse; font-size: 12px; }
    .times th { text-align: left; font-weight: 600; color: var(--gray); padding: 0 8px 6px 0; }
    .times td { padding: 5px 8px 5px 0; border-top: 1px solid var(--line); }
    .times th:last-child, .times td:last-child { text-align: right; font-variant-numeric: tabular-nums; }
  `,
})
export class ProblemsExplorer {
  readonly problems = input.required<readonly AlertsProblem[]>();
  /** The picked dates, one per day (YYYY-MM-DD, local), oldest first: the chart's days. */
  readonly days = input.required<readonly string[]>();
  readonly stageIcons = input.required<Record<AlertsStageId, IconName>>();
  readonly closed = output<void>();

  protected readonly stageLabels = STAGE_LABELS;

  protected readonly groups = computed<ProblemGroup[]>(() => {
    const groups = new Map<string, ProblemGroup>();
    for (const problem of this.problems()) {
      const key = `${problem.stage}|${problem.message}`;
      const group = groups.get(key);
      if (group) {
        group.occurrences.push(problem);
        group.total += problem.count;
        if (problem.at < group.firstAt) group.firstAt = problem.at;
        if (problem.at > group.lastAt) group.lastAt = problem.at;
        if (problem.severity === 'error') group.severity = 'error';
      } else {
        groups.set(key, {
          key,
          stage: problem.stage,
          severity: problem.severity,
          message: problem.message,
          occurrences: [problem],
          total: problem.count,
          firstAt: problem.at,
          lastAt: problem.at,
        });
      }
    }
    const sorted = [...groups.values()].sort((first, second) => second.lastAt.localeCompare(first.lastAt));
    for (const group of sorted) group.occurrences.sort((first, second) => second.at.localeCompare(first.at));
    return sorted;
  });

  protected readonly totalCount = computed(() => this.groups().reduce((total, group) => total + group.total, 0));

  /** The newest problem is open to start with, and again if the picked one goes away. */
  protected readonly selectedKey = linkedSignal<ProblemGroup[], string | null>({
    source: this.groups,
    computation: (groups, previous) =>
      groups.some((group) => group.key === previous?.value) ? previous!.value : (groups[0]?.key ?? null),
  });

  protected readonly selectedGroup = computed(() => this.groups().find((group) => group.key === this.selectedKey()) ?? null);

  protected readonly dayCounts = computed<DayCount[]>(() => {
    const counts = new Map(this.days().map((day) => [day, 0]));
    for (const occurrence of this.selectedGroup()?.occurrences ?? []) {
      const day = localDay(occurrence.at);
      if (counts.has(day)) counts.set(day, counts.get(day)! + occurrence.count);
    }
    return [...counts].map(([day, count]) => ({ day, count }));
  });

  protected severityColor(severity: AlertsProblem['severity']): string {
    return severity === 'error' ? 'var(--kind-bug)' : 'var(--kind-confusing)';
  }

  protected move(step: number, event: Event): void {
    const groups = this.groups();
    const index = groups.findIndex((group) => group.key === this.selectedKey());
    const next = groups[index + step];
    if (!next) return;
    event.preventDefault();
    this.selectedKey.set(next.key);
  }
}
