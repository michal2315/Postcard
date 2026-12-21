import { Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Team } from '@postcard/shared';
import { MongoClient, type Collection } from 'mongodb';

/** Where teams are kept. MongoTeamStore when MONGO_URL is set, in memory otherwise. */
export abstract class TeamStore {
  abstract list(): Promise<Team[]>;
  /** False when a team with this id already exists. */
  abstract insert(team: Team): Promise<boolean>;
  /** False when there is no such team. */
  abstract replace(team: Team): Promise<boolean>;
  abstract remove(teamId: string): Promise<boolean>;
}

type TeamDocument = Omit<Team, 'id'> & { _id: string };

const DUPLICATE_KEY = 11_000;

/** The `teams` collection: one document per team, with the team's id as _id. */
export class MongoTeamStore extends TeamStore implements OnModuleDestroy {
  private readonly logger = new Logger('Mongo');
  private connection: Promise<MongoClient> | null = null;

  constructor(
    private readonly url: string,
    private readonly databaseName: string,
    private readonly firstTeams: readonly Team[],
  ) {
    super();
  }

  async list(): Promise<Team[]> {
    const teams = await this.teams();
    return (await teams.find().sort({ name: 1 }).toArray()).map(({ _id, ...team }) => ({ id: _id, ...team }));
  }

  async insert(team: Team): Promise<boolean> {
    try {
      await (await this.teams()).insertOne(toDocument(team));
      return true;
    } catch (error) {
      if ((error as { code?: unknown }).code === DUPLICATE_KEY) return false;
      throw error;
    }
  }

  async replace(team: Team): Promise<boolean> {
    const { _id, ...fields } = toDocument(team);
    return (await (await this.teams()).replaceOne({ _id }, fields)).matchedCount === 1;
  }

  async remove(teamId: string): Promise<boolean> {
    return (await (await this.teams()).deleteOne({ _id: teamId })).deletedCount === 1;
  }

  async onModuleDestroy(): Promise<void> {
    await (await this.connection?.catch(() => null))?.close();
  }

  private async teams(): Promise<Collection<TeamDocument>> {
    this.connection ??= this.connect();
    return this.collectionOf(await this.connection);
  }

  /** Connects, and fills the collection with the first teams if it is empty. */
  private async connect(): Promise<MongoClient> {
    // A client that failed to connect stays closed, so each attempt gets a new one.
    const client = new MongoClient(this.url, { serverSelectionTimeoutMS: 5000 });
    try {
      await client.connect();
      await this.seed(this.collectionOf(client));
      return client;
    } catch (error) {
      this.connection = null;
      await client.close().catch(() => undefined);
      throw error;
    }
  }

  private collectionOf(client: MongoClient): Collection<TeamDocument> {
    return client.db(this.databaseName).collection<TeamDocument>('teams');
  }

  private async seed(collection: Collection<TeamDocument>): Promise<void> {
    if ((await collection.estimatedDocumentCount()) > 0) return;
    // Upserts, so two servers starting together don't trip over each other.
    for (const { _id, ...fields } of this.firstTeams.map(toDocument)) {
      await collection.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true });
    }
    this.logger.log(`Added the first ${this.firstTeams.length} teams to ${this.databaseName}.teams`);
  }
}

function toDocument({ id, ...team }: Team): TeamDocument {
  return { _id: id, ...team };
}

export class MemoryTeamStore extends TeamStore {
  private teams: Team[];

  constructor(firstTeams: readonly Team[]) {
    super();
    this.teams = structuredClone([...firstTeams]);
  }

  async list(): Promise<Team[]> {
    return structuredClone(this.teams).sort((first, second) => first.name.localeCompare(second.name));
  }

  async insert(team: Team): Promise<boolean> {
    if (this.teams.some((existing) => existing.id === team.id)) return false;
    this.teams.push(structuredClone(team));
    return true;
  }

  async replace(team: Team): Promise<boolean> {
    const index = this.teams.findIndex((existing) => existing.id === team.id);
    if (index < 0) return false;
    this.teams[index] = structuredClone(team);
    return true;
  }

  async remove(teamId: string): Promise<boolean> {
    const before = this.teams.length;
    this.teams = this.teams.filter((team) => team.id !== teamId);
    return this.teams.length < before;
  }
}
