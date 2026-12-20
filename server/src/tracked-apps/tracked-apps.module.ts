import { Module } from '@nestjs/common';
import { TrackedAppsController } from './tracked-apps.controller';

@Module({
  controllers: [TrackedAppsController],
})
export class TrackedAppsModule {}
