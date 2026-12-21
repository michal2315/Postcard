import { Global, Logger, Module } from '@nestjs/common';
import { FIRST_TEAMS } from './first-teams';
import { MemoryTeamStore, MongoTeamStore, TeamStore } from './team-store';
import { TeamsController } from './teams.controller';
import { TeamsService } from './teams.service';

/** Teams in Mongo when MONGO_URL is set, in memory otherwise. */
@Global()
@Module({
  controllers: [TeamsController],
  providers: [
    TeamsService,
    {
      provide: TeamStore,
      useFactory: (): TeamStore => {
        const url = process.env['MONGO_URL'];
        const databaseName = process.env['MONGO_DATABASE'] ?? 'postcard';
        // The address can hold a password, so it is never logged.
        new Logger('Teams').log(url ? `Teams are kept in Mongo, database "${databaseName}"` : 'No MONGO_URL: teams are kept in memory and reset on restart');
        return url ? new MongoTeamStore(url, databaseName, FIRST_TEAMS) : new MemoryTeamStore(FIRST_TEAMS);
      },
    },
  ],
  exports: [TeamsService],
})
export class TeamsModule {}
