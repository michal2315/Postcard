import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import type { Team } from '@postcard/shared';
import { TeamsService } from './teams.service';

/** Until there is a login the server can't tell who is asking, so anyone who reaches it can change teams. */
@Controller('teams')
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  list(): Promise<Team[]> {
    return this.teams.list();
  }

  @Post()
  add(@Body() body: unknown): Promise<Team> {
    return this.teams.add(body);
  }

  @Put(':teamId')
  save(@Param('teamId') teamId: string, @Body() body: unknown): Promise<Team> {
    return this.teams.save(teamId, body);
  }

  @Delete(':teamId')
  @HttpCode(204)
  remove(@Param('teamId') teamId: string): Promise<void> {
    return this.teams.remove(teamId);
  }
}
