import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { JiraIssueLink } from '@postcard/shared';
import { Icon } from '../icon/icon';

/** The item's Jira issue key, opening the issue in a new tab. */
@Component({
  selector: 'pc-jira-link',
  imports: [Icon],
  template: `
    <a [href]="issue().url" target="_blank" rel="noopener" title="Open in Jira">
      {{ issue().key }}
      <pc-icon name="external-link" [size]="12" />
    </a>
  `,
  styles: `
    a { display: inline-flex; align-items: center; gap: 4px; color: inherit; text-decoration: none; }
    a:hover { color: var(--navy); text-decoration: underline; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JiraLink {
  readonly issue = input.required<JiraIssueLink>();
}
