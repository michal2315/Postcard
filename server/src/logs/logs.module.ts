import { Global, Logger, Module } from '@nestjs/common';
import { MockDatabase } from '../mock-data/mock-database';
import { ELASTIC_CONFIG } from './elastic-config';
import { ElasticLogStore } from './elastic-log-store';
import { FakeLogStore } from './fake-log-store';
import { LogStore } from './log-store';

/** Elasticsearch when ELASTIC_URL is set, fake logs otherwise. */
@Global()
@Module({
  providers: [
    {
      provide: LogStore,
      inject: [MockDatabase],
      useFactory: (database: MockDatabase): LogStore => {
        if (ELASTIC_CONFIG.url) {
          new Logger('Logs').log(`Reading logs from ${ELASTIC_CONFIG.url}`);
          return new ElasticLogStore();
        }
        return new FakeLogStore(database);
      },
    },
  ],
  exports: [LogStore],
})
export class LogsModule {}
