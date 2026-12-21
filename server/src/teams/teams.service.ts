import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { JiraBoard, Team, TeamJiraSettings, TrackedAppId } from '@postcard/shared';
import { APP_OWNER_TEAMS, TRACKED_APP_IDS } from '../tracked-apps/tracked-apps.catalog';
import { TeamStore } from './team-store';

const CACHE_MS = 30_000;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]+$/;

/** The teams, and which Jira project and boards each one's apps use. */
@Injectable()
export class TeamsService {
  private readonly logger = new Logger('Teams');
  private cached: { at: number; teams: Team[] } | null = null;

  constructor(private readonly store: TeamStore) {}

  /** Kept for 30 seconds. If the database stops answering, the last known teams are used. */
  async list(): Promise<Team[]> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.teams;
    try {
      this.cached = { at: Date.now(), teams: await this.store.list() };
    } catch (error) {
      this.logger.error(`Could not read the teams: ${String(error)}`);
      if (!this.cached) throw new ServiceUnavailableException("The teams database didn't answer. Try again in a moment.");
      this.cached = { ...this.cached, at: Date.now() };
    }
    return this.cached.teams;
  }

  async add(body: unknown): Promise<Team> {
    const values = readTeam(body);
    const base = values.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team';
    for (let suffix = 1; suffix < 50; suffix++) {
      const team = { id: suffix === 1 ? base : `${base}-${suffix}`, ...values };
      if (await this.write(() => this.store.insert(team))) return team;
    }
    throw new ConflictException(`There are too many teams called "${values.name}"`);
  }

  async save(teamId: string, body: unknown): Promise<Team> {
    const team = { id: teamId, ...readTeam(body) };
    if (!(await this.write(() => this.store.replace(team)))) throw new NotFoundException(`No team "${teamId}"`);
    return team;
  }

  async remove(teamId: string): Promise<void> {
    if (TRACKED_APP_IDS.some((appId) => APP_OWNER_TEAMS[appId] === teamId)) {
      throw new ConflictException("Move this team's apps to another team first");
    }
    if (!(await this.write(() => this.store.remove(teamId)))) throw new NotFoundException(`No team "${teamId}"`);
  }

  async jiraFor(appId: TrackedAppId): Promise<TeamJiraSettings | null> {
    return (await this.list()).find((team) => team.id === APP_OWNER_TEAMS[appId])?.jira ?? null;
  }

  /** The Jira projects the tracked apps' issues are in. */
  async projectKeys(): Promise<string[]> {
    const owners = new Set(Object.values(APP_OWNER_TEAMS));
    const keys = (await this.list()).filter((team) => owners.has(team.id)).map((team) => team.jira.projectKey);
    return [...new Set(keys.filter((key) => key !== null))];
  }

  private async write<Result>(change: () => Promise<Result>): Promise<Result> {
    try {
      return await change();
    } catch (error) {
      this.logger.error(`Could not change the teams: ${String(error)}`);
      throw new ServiceUnavailableException("The teams database didn't answer. Nothing was saved.");
    } finally {
      this.cached = null;
    }
  }
}

function readTeam(body: unknown): Omit<Team, 'id'> {
  const values = (body ?? {}) as { name?: unknown; adGroup?: unknown; jira?: Partial<TeamJiraSettings> };
  const name = typeof values.name === 'string' ? values.name.trim() : '';
  const adGroup = typeof values.adGroup === 'string' ? values.adGroup.trim() : '';
  if (!name || !adGroup) throw new BadRequestException('A team needs a name and an AD group');
  const projectKey = values.jira?.projectKey || null;
  if (projectKey !== null && (typeof projectKey !== 'string' || !PROJECT_KEY.test(projectKey))) {
    throw new BadRequestException(`"${String(projectKey)}" is not a Jira project key`);
  }
  return {
    name,
    adGroup,
    jira: { projectKey, feedbackBoard: readBoard(values.jira?.feedbackBoard), errorsBoard: readBoard(values.jira?.errorsBoard) },
  };
}

function readBoard(value: unknown): JiraBoard | null {
  if (value === undefined || value === null) return null;
  const board = value as Partial<JiraBoard>;
  if (!Number.isInteger(board.id) || typeof board.name !== 'string') throw new BadRequestException('A board needs an id and a name');
  return { id: board.id!, name: board.name };
}
