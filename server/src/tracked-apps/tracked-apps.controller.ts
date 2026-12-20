import { Controller, Get } from '@nestjs/common';
import type { TrackedApp } from '@postcard/shared';
import { TRACKED_APPS } from './tracked-apps.catalog';

@Controller('tracked-apps')
export class TrackedAppsController {
  @Get()
  listTrackedApps(): readonly TrackedApp[] {
    return TRACKED_APPS;
  }
}
