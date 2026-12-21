import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { FeedbackKind, JiraIssueFields, JiraIssueUpdate, JiraOption, JiraRelationOption } from '@postcard/shared';
import { JiraApi } from '../../core/api/jira-api';
import { RefreshTicker, reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { Autocomplete } from '../autocomplete/autocomplete';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icon-paths';
import { FEEDBACK_KIND_OPTIONS, findOption } from '../labels';
import { jiraErrorMessage, SaveError } from '../save-error/save-error';

/** Jira's usual priorities. Any other name is shown without an icon. */
const PRIORITY_ICONS: Record<string, { name: IconName; color: string }> = {
  highest: { name: 'chevrons-up', color: 'var(--kind-bug)' },
  high: { name: 'chevrons-up', color: 'var(--kind-confusing)' },
  medium: { name: 'equals', color: 'var(--status-in-progress)' },
  low: { name: 'minus', color: 'var(--gray)' },
  lowest: { name: 'chevron-down', color: 'var(--gray)' },
};

/** Notes being typed, and what they looked like before. */
interface NotesDraft {
  text: string;
  startedFrom: string;
}

/**
 * The item's Jira fields, each one editable in place and saved straight away.
 * Used for feedback and errors alike. The status has its own picker in the header.
 */
@Component({
  selector: 'pc-jira-fields',
  imports: [Autocomplete, Icon, SaveError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './jira-fields.html',
  styleUrl: './jira-fields.css',
})
export class JiraFields {
  readonly issueKey = input.required<string>();

  private readonly jiraApi = inject(JiraApi);
  private readonly refreshTicker = inject(RefreshTicker);

  protected readonly fieldsResource = httpResource<JiraIssueFields>(() => `/api/jira/issues/${this.issueKey()}`);
  /** Only the issue on screen: while the next one loads, the last one's fields must not be editable. */
  protected readonly fields = computed(() => {
    const fields = this.fieldsResource.hasValue() ? this.fieldsResource.value() : null;
    return fields?.key === this.issueKey() ? fields : null;
  });

  /** Stays as it was while moving between items. */
  protected readonly showsMore = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  /** By issue key, so unsaved notes are still there when coming back to an item. */
  private readonly drafts = signal<ReadonlyMap<string, NotesDraft>>(new Map());
  protected readonly draft = computed(() => this.drafts().get(this.issueKey()) ?? null);
  protected readonly notes = computed(() => this.draft()?.text ?? this.fields()?.notes ?? '');

  protected readonly relations = signal<JiraRelationOption[]>([]);
  /** Null when not adding a link. */
  protected readonly newRelation = signal<JiraRelationOption | null>(null);

  protected readonly findPriorities = (text: string) => this.choicesMatching('priorities', text);
  protected readonly findTypes = (text: string) => this.choicesMatching('types', text);
  protected readonly findUsers = (text: string) => this.jiraApi.findUsers(this.issueKey(), text);
  protected readonly findEpics = (text: string) => this.jiraApi.findEpics(text);
  protected readonly findIssues = async (text: string) =>
    without(await this.jiraApi.findIssues(text), [this.issueKey(), ...(this.fields()?.links ?? []).map((link) => link.issue.key)]);
  protected readonly findLabels = async (text: string) => without(await this.jiraApi.findLabels(text), this.fields()?.labels);
  protected readonly findComponents = async (text: string) => without(await this.choicesMatching('components', text), this.fields()?.components);
  protected readonly findKinds = async (text: string): Promise<JiraOption[]> =>
    FEEDBACK_KIND_OPTIONS.filter((kind) => includes(kind.label, text)).map((kind) => ({ value: kind.value, label: kind.label, hint: null }));

  protected readonly priorityIcon = (option: { value: string }) => PRIORITY_ICONS[option.value.toLowerCase()] ?? null;
  protected readonly kindIcon = (option: { value: string }) => {
    const kind = findOption(FEEDBACK_KIND_OPTIONS, option.value as FeedbackKind);
    return { name: kind.iconName, color: kind.color };
  };

  constructor() {
    reloadOnRefresh(this.fieldsResource);
  }

  protected kindLabel(kind: FeedbackKind): string {
    return findOption(FEEDBACK_KIND_OPTIONS, kind).label;
  }

  protected withoutItem(items: readonly string[], item: string): string[] {
    return items.filter((other) => other !== item);
  }

  protected save(update: JiraIssueUpdate): Promise<boolean> {
    return this.saving((issueKey) => this.jiraApi.update(issueKey, update));
  }

  /** The lists show the kind and the app (the component), so they reload after these. */
  protected async saveAndRefresh(update: JiraIssueUpdate): Promise<void> {
    if (await this.save(update)) this.refreshTicker.refreshNow();
  }

  protected setKind(value: string): void {
    void this.saveAndRefresh({ kind: value as FeedbackKind });
  }

  protected saveTitle(box: HTMLInputElement): void {
    const fields = this.fields();
    const title = box.value.trim();
    if (!fields || title === fields.title) return;
    // Jira needs a title.
    if (!title) {
      box.value = fields.title;
      return;
    }
    void this.save({ title });
  }

  protected typeNotes(text: string): void {
    const startedFrom = this.draft()?.startedFrom ?? this.fields()?.notes ?? '';
    this.changeDraft(this.issueKey(), { text, startedFrom });
  }

  /** Saves when leaving the box. A draft that couldn't be saved stays, so nothing typed is lost. */
  protected async saveNotes(): Promise<void> {
    const issueKey = this.issueKey();
    const draft = this.draft();
    if (!draft) return;
    const isUnchanged = draft.text.trim() === draft.startedFrom.trim();
    if (!isUnchanged && !(await this.save({ notes: draft.text, previousNotes: draft.startedFrom }))) return;
    const latest = this.drafts().get(issueKey);
    // If more was typed while it was saving, that goes on from what was just saved.
    this.changeDraft(issueKey, latest && latest.text !== draft.text ? { text: latest.text, startedFrom: draft.text } : null);
  }

  protected discardNotes(): void {
    this.changeDraft(this.issueKey(), null);
    this.errorMessage.set(null);
    this.fieldsResource.reload();
  }

  protected async startLink(): Promise<void> {
    try {
      const { relations } = await this.jiraApi.choices(this.issueKey());
      this.relations.set(relations);
      this.newRelation.set(relations.find((relation) => relation.typeName === 'Relates') ?? relations[0] ?? null);
    } catch (error) {
      this.errorMessage.set(jiraErrorMessage(error));
    }
  }

  protected chooseRelation(index: string): void {
    this.newRelation.set(this.relations()[Number(index)] ?? null);
  }

  protected addLink(otherKey: string): void {
    const relation = this.newRelation();
    if (!relation) return;
    this.newRelation.set(null);
    void this.saving((issueKey) => this.jiraApi.addLink(issueKey, { typeName: relation.typeName, direction: relation.direction, issueKey: otherKey }));
  }

  protected removeLink(linkId: string): void {
    void this.saving((issueKey) => this.jiraApi.removeLink(issueKey, linkId));
  }

  private async saving(change: (issueKey: string) => Promise<JiraIssueFields>): Promise<boolean> {
    const issueKey = this.issueKey();
    this.errorMessage.set(null);
    try {
      const saved = await change(issueKey);
      // The person may have moved on to another item while this was saving.
      if (this.issueKey() === issueKey) this.fieldsResource.set(saved);
      return true;
    } catch (error) {
      this.errorMessage.set(`${issueKey}: ${jiraErrorMessage(error)}`);
      return false;
    }
  }

  private changeDraft(issueKey: string, draft: NotesDraft | null): void {
    this.drafts.update((drafts) => {
      const changed = new Map(drafts);
      if (draft) changed.set(issueKey, draft);
      else changed.delete(issueKey);
      return changed;
    });
  }

  private async choicesMatching(list: 'priorities' | 'types' | 'components', text: string): Promise<JiraOption[]> {
    const choices = await this.jiraApi.choices(this.issueKey());
    return choices[list].filter((name) => includes(name, text)).map((name) => ({ value: name, label: name, hint: null }));
  }
}

function includes(name: string, text: string): boolean {
  return name.toLowerCase().includes(text.toLowerCase());
}

function without(options: JiraOption[], taken: readonly string[] = []): JiraOption[] {
  return options.filter((option) => !taken.includes(option.value));
}
