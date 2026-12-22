import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import type { ManagedApp } from '@postcard/shared';
import { ManagedAppsService } from './managed-apps.service';

/** Like teams: until there is a login, anyone who reaches the server can change apps. */
@Controller('apps')
export class ManagedAppsController {
  constructor(private readonly apps: ManagedAppsService) {}

  @Get()
  list(): Promise<ManagedApp[]> {
    return this.apps.list();
  }

  @Post()
  add(@Body() body: unknown): Promise<ManagedApp> {
    return this.apps.add(body);
  }

  @Put(':appId')
  save(@Param('appId') appId: string, @Body() body: unknown): Promise<ManagedApp> {
    return this.apps.save(appId, body);
  }

  @Delete(':appId')
  @HttpCode(204)
  remove(@Param('appId') appId: string): Promise<void> {
    return this.apps.remove(appId);
  }
}
