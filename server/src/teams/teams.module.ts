import { Global, Logger, Module } from '@nestjs/common';
import { FIRST_APPS } from './first-apps';
import { FIRST_TEAMS } from './first-teams';
import { ManagedAppStore, MemoryItemStore, MongoItemStore, TeamStore } from './item-store';
import { ManagedAppsController } from './managed-apps.controller';
import { ManagedAppsService } from './managed-apps.service';
import { TeamsController } from './teams.controller';
import { TeamsService } from './teams.service';

const MONGO_URL = process.env['MONGO_URL'];
const MONGO_DATABASE = process.env['MONGO_DATABASE'] ?? 'postcard';

/** Teams and their apps: in Mongo when MONGO_URL is set, in memory otherwise. */
@Global()
@Module({
  controllers: [TeamsController, ManagedAppsController],
  providers: [
    TeamsService,
    ManagedAppsService,
    {
      provide: TeamStore,
      useFactory: (): TeamStore =>
        MONGO_URL ? new MongoItemStore(MONGO_URL, MONGO_DATABASE, 'teams', FIRST_TEAMS) : new MemoryItemStore(FIRST_TEAMS),
    },
    {
      provide: ManagedAppStore,
      useFactory: (): ManagedAppStore =>
        MONGO_URL ? new MongoItemStore(MONGO_URL, MONGO_DATABASE, 'apps', FIRST_APPS) : new MemoryItemStore(FIRST_APPS),
    },
  ],
  exports: [TeamsService],
})
export class TeamsModule {
  constructor() {
    // The address can hold a password, so it is never logged.
    new Logger('Teams').log(
      MONGO_URL ? `Teams and apps are kept in Mongo, database "${MONGO_DATABASE}"` : 'No MONGO_URL: teams and apps are kept in memory and reset on restart',
    );
  }
}
