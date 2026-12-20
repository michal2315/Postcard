import { Global, Module } from '@nestjs/common';
import { MockDatabase } from './mock-database';

/** Makes the mock database available to every feature module. */
@Global()
@Module({
  providers: [MockDatabase],
  exports: [MockDatabase],
})
export class MockDataModule {}
