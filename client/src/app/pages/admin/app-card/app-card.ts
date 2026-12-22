import { ChangeDetectionStrategy, Component, computed, input, type OnInit, output, signal } from '@angular/core';
import type { ManagedApp, OptionalPageId, Team } from '@postcard/shared';
import { OPTIONAL_PAGES, PAGE_CATALOG } from '../../../core/pages/page-catalog';
import { SCENE_IDS, SCENE_NAMES } from '../../../core/logos/postcard-scenes';
import { AppLogo } from '../../../shared/app-logo/app-logo';
import { Icon } from '../../../shared/icon/icon';

const LOGO_TYPES = ['image/svg+xml', 'image/png', 'image/webp'];
const MAX_LOGO_BYTES = 200 * 1024;

/** The pages every app has, shown before the app's extras. */
const PAGES_FOR_EVERY_APP = PAGE_CATALOG.filter((page) => !page.onlyForApps && page.id !== 'admin');

/**
 * One app on the admin page: its details, and an Edit button that turns the card into a form.
 * Edits go to a draft and only leave the card on Save.
 */
@Component({
  selector: 'pc-app-card',
  imports: [AppLogo, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app-card.html',
  styleUrl: './app-card.css',
})
export class AppCard implements OnInit {
  readonly app = input.required<ManagedApp>();
  readonly teams = input.required<readonly Team[]>();
  /** A new app: opens as a form, saves as "Add app", and can't be removed. */
  readonly isNew = input(false);
  /** Saves the form's app. False when it didn't work, and then the form stays open. */
  readonly save = input.required<(app: ManagedApp) => Promise<boolean>>();
  /** Only admins see the Edit button. */
  readonly canEdit = input(false);

  readonly remove = output<void>();
  readonly cancelNew = output<void>();

  protected readonly pagesForEveryApp = PAGES_FOR_EVERY_APP;
  protected readonly optionalPages = OPTIONAL_PAGES;
  protected readonly sceneIds = SCENE_IDS;
  protected readonly sceneNames = SCENE_NAMES;

  /** The form's values while editing; `null` when just showing the app. */
  protected readonly draft = signal<ManagedApp | null>(null);

  protected readonly ownerTeam = computed(() => this.teams().find((team) => team.id === this.app().ownerTeamId));
  protected readonly enabledExtraPages = computed(() => OPTIONAL_PAGES.filter((page) => this.app().extraPages.includes(page.id)));
  protected readonly logoError = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly canSave = computed(() => !this.isSaving() && !!this.draft()?.name.trim() && !!this.draft()?.ownerTeamId);

  ngOnInit(): void {
    if (this.isNew()) {
      this.startEditing();
    }
  }

  protected startEditing(): void {
    this.logoError.set(null);
    this.draft.set(structuredClone(this.app()));
  }

  /** Reads the chosen image into the draft. Kept as a data url until the server can store logos. */
  protected chooseLogo(event: Event): void {
    const fileInput = event.target as HTMLInputElement;
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) {
      return;
    }
    if (!LOGO_TYPES.includes(file.type)) {
      this.logoError.set('Use an SVG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.logoError.set(`Keep it under ${MAX_LOGO_BYTES / 1024} KB.`);
      return;
    }
    this.logoError.set(null);
    const reader = new FileReader();
    reader.onload = () => this.update({ logoPath: reader.result as string });
    reader.readAsDataURL(file);
  }

  protected cancel(): void {
    this.draft.set(null);
    if (this.isNew()) {
      this.cancelNew.emit();
    }
  }

  protected async submit(): Promise<void> {
    const draft = this.draft();
    if (!draft || !this.canSave()) {
      return;
    }
    this.isSaving.set(true);
    if (await this.save()({ ...draft, name: draft.name.trim(), url: draft.url.trim() })) {
      this.draft.set(null);
    }
    this.isSaving.set(false);
  }

  protected update(change: Partial<ManagedApp>): void {
    this.draft.update((draft) => (draft ? { ...draft, ...change } : draft));
  }

  protected hasDraftPage(pageId: OptionalPageId): boolean {
    return this.draft()?.extraPages.includes(pageId) ?? false;
  }

  protected toggleDraftPage(pageId: OptionalPageId): void {
    const extraPages = this.draft()?.extraPages ?? [];
    this.update({ extraPages: extraPages.includes(pageId) ? extraPages.filter((id) => id !== pageId) : [...extraPages, pageId] });
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
