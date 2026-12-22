import { BadRequestException, ConflictException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { ManagedApp, OptionalPageId, SceneId } from '@postcard/shared';
import { insertWithNewId, ManagedAppStore, TeamStore } from './item-store';

const COLOUR = /^#[0-9a-f]{6}$/;
const LOGO_FILE = /^logos\/[a-z0-9-]+\.svg$/;
const UPLOADED_LOGO = /^data:image\/(svg\+xml|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** The admin page takes images up to 200 KB, which are a third longer as text. */
const MAX_LOGO_LENGTH = 280_000;

/** Records rather than lists, so a new scene or page that is missing here doesn't compile. */
const SCENE_IDS: Record<SceneId, true> = {
  mountains: true, balloon: true, sailboat: true, lighthouse: true, 'big-ben': true, 'london-bus': true, rocket: true, cactus: true, whale: true, tent: true,
};
const OPTIONAL_PAGE_IDS: Record<OptionalPageId, true> = { 'ai-suggestions': true, alerts: true, survey: true };

/** The apps on the Admin page, with the colour and picture their logos are drawn from. */
@Injectable()
export class ManagedAppsService {
  private readonly logger = new Logger('Apps');

  constructor(
    private readonly store: ManagedAppStore,
    private readonly teamStore: TeamStore,
  ) {}

  list(): Promise<ManagedApp[]> {
    return this.askDatabase(() => this.store.list(), 'Try again in a moment.');
  }

  async add(body: unknown): Promise<ManagedApp> {
    const values = readApp(body);
    return this.askDatabase(async () => {
      await this.checkTeamExists(values.ownerTeamId);
      const app = await insertWithNewId<ManagedApp>(this.store, values, 'app');
      if (!app) throw new ConflictException(`There are too many apps called "${values.name}"`);
      return app;
    }, 'Nothing was saved.');
  }

  async save(appId: string, body: unknown): Promise<ManagedApp> {
    const app = { id: appId, ...readApp(body) };
    return this.askDatabase(async () => {
      await this.checkTeamExists(app.ownerTeamId);
      if (!(await this.store.replace(app))) throw new NotFoundException(`No app "${appId}"`);
      return app;
    }, 'Nothing was saved.');
  }

  async remove(appId: string): Promise<void> {
    await this.askDatabase(async () => {
      if (!(await this.store.remove(appId))) throw new NotFoundException(`No app "${appId}"`);
    }, 'Nothing was removed.');
  }

  private async checkTeamExists(teamId: string): Promise<void> {
    if (!(await this.teamStore.list()).some((team) => team.id === teamId)) {
      throw new BadRequestException(`No team "${teamId}"`);
    }
  }

  private async askDatabase<Result>(ask: () => Promise<Result>, consequence: string): Promise<Result> {
    try {
      return await ask();
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`The apps database failed: ${String(error)}`);
      throw new ServiceUnavailableException(`The apps database didn't answer. ${consequence}`);
    }
  }
}

function readApp(body: unknown): Omit<ManagedApp, 'id'> {
  const values = (body ?? {}) as Record<keyof ManagedApp, unknown>;
  const name = readText(values.name);
  const ownerTeamId = readText(values.ownerTeamId);
  const url = readText(values.url);
  const colour = readText(values.colour).toLowerCase();
  const logoPath = values.logoPath ?? null;
  const extraPages = values.extraPages ?? [];

  if (!name || !ownerTeamId) throw new BadRequestException('An app needs a name and an owner team');
  if (url && !/^https?:\/\//i.test(url)) throw new BadRequestException('The URL has to start with http:// or https://');
  if (!COLOUR.test(colour)) throw new BadRequestException('The colour has to look like #3b3bb3');
  if (typeof values.sceneId !== 'string' || !Object.hasOwn(SCENE_IDS, values.sceneId)) {
    throw new BadRequestException('Pick one of the postcards');
  }
  if (logoPath !== null && !isLogo(logoPath)) throw new BadRequestException('The logo has to be an SVG, PNG or WebP image under 200 KB');
  if (!Array.isArray(extraPages) || !extraPages.every((pageId) => Object.hasOwn(OPTIONAL_PAGE_IDS, pageId))) {
    throw new BadRequestException('There is no such page');
  }
  return { name, ownerTeamId, url, logoPath, sceneId: values.sceneId as SceneId, colour, extraPages: [...new Set(extraPages as OptionalPageId[])] };
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isLogo(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_LOGO_LENGTH && (LOGO_FILE.test(value) || UPLOADED_LOGO.test(value));
}
