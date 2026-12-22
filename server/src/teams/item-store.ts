import { Logger, type OnModuleDestroy } from '@nestjs/common';
import type { ManagedApp, Team } from '@postcard/shared';
import { MongoClient, type Collection } from 'mongodb';

interface Item {
  id: string;
  name: string;
}

/** Where a list of items is kept. MongoItemStore when MONGO_URL is set, in memory otherwise. */
export abstract class ItemStore<StoredItem extends Item> {
  abstract list(): Promise<StoredItem[]>;
  /** False when an item with this id already exists. */
  abstract insert(item: StoredItem): Promise<boolean>;
  /** False when there is no such item. */
  abstract replace(item: StoredItem): Promise<boolean>;
  abstract remove(itemId: string): Promise<boolean>;
}

/** What the services ask Nest for. */
export abstract class TeamStore extends ItemStore<Team> {}
export abstract class ManagedAppStore extends ItemStore<ManagedApp> {}

/** An item as Mongo keeps it: its id is the _id. */
interface ItemDocument {
  _id: string;
  [field: string]: unknown;
}

const DUPLICATE_KEY = 11_000;

/** One collection, with one document per item. */
export class MongoItemStore<StoredItem extends Item> extends ItemStore<StoredItem> implements OnModuleDestroy {
  private readonly logger = new Logger('Mongo');
  private connection: Promise<MongoClient> | null = null;

  constructor(
    private readonly url: string,
    private readonly databaseName: string,
    private readonly collectionName: string,
    private readonly firstItems: readonly StoredItem[],
  ) {
    super();
  }

  async list(): Promise<StoredItem[]> {
    const collection = await this.collection();
    return (await collection.find().sort({ name: 1 }).toArray()).map(({ _id, ...fields }) => ({ id: _id, ...fields }) as unknown as StoredItem);
  }

  async insert(item: StoredItem): Promise<boolean> {
    try {
      await (await this.collection()).insertOne(toDocument(item));
      return true;
    } catch (error) {
      if ((error as { code?: unknown }).code === DUPLICATE_KEY) return false;
      throw error;
    }
  }

  async replace(item: StoredItem): Promise<boolean> {
    const { _id, ...fields } = toDocument(item);
    return (await (await this.collection()).replaceOne({ _id }, fields)).matchedCount === 1;
  }

  async remove(itemId: string): Promise<boolean> {
    return (await (await this.collection()).deleteOne({ _id: itemId })).deletedCount === 1;
  }

  async onModuleDestroy(): Promise<void> {
    await (await this.connection?.catch(() => null))?.close();
  }

  private async collection(): Promise<Collection<ItemDocument>> {
    this.connection ??= this.connect();
    return this.collectionOf(await this.connection);
  }

  /** Connects, and fills the collection with the first items if it is empty. */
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

  private collectionOf(client: MongoClient): Collection<ItemDocument> {
    return client.db(this.databaseName).collection<ItemDocument>(this.collectionName);
  }

  private async seed(collection: Collection<ItemDocument>): Promise<void> {
    if ((await collection.estimatedDocumentCount()) > 0) return;
    // Upserts, so two servers starting together don't trip over each other.
    for (const { _id, ...fields } of this.firstItems.map(toDocument)) {
      await collection.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true });
    }
    this.logger.log(`Added the first ${this.firstItems.length} ${this.collectionName} to ${this.databaseName}.${this.collectionName}`);
  }
}

function toDocument({ id, ...fields }: Item): ItemDocument {
  return { _id: id, ...fields };
}

export class MemoryItemStore<StoredItem extends Item> extends ItemStore<StoredItem> {
  private items: StoredItem[];

  constructor(firstItems: readonly StoredItem[]) {
    super();
    this.items = structuredClone([...firstItems]);
  }

  async list(): Promise<StoredItem[]> {
    return structuredClone(this.items).sort((first, second) => first.name.localeCompare(second.name));
  }

  async insert(item: StoredItem): Promise<boolean> {
    if (this.items.some((existing) => existing.id === item.id)) return false;
    this.items.push(structuredClone(item));
    return true;
  }

  async replace(item: StoredItem): Promise<boolean> {
    const index = this.items.findIndex((existing) => existing.id === item.id);
    if (index < 0) return false;
    this.items[index] = structuredClone(item);
    return true;
  }

  async remove(itemId: string): Promise<boolean> {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== itemId);
    return this.items.length < before;
  }
}

/** Adds an item under an id made from its name, with a number added if it's taken. Null when there are too many. */
export async function insertWithNewId<StoredItem extends Item>(
  store: ItemStore<StoredItem>,
  values: Omit<StoredItem, 'id'> & { name: string },
  idWithoutLetters: string,
): Promise<StoredItem | null> {
  const base = values.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || idWithoutLetters;
  for (let suffix = 1; suffix < 50; suffix++) {
    const item = { id: suffix === 1 ? base : `${base}-${suffix}`, ...values } as unknown as StoredItem;
    if (await store.insert(item)) return item;
  }
  return null;
}
