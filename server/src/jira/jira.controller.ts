import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { JiraBoardLinks, JiraChoices, JiraIssueFields, JiraOption } from '@postcard/shared';
import { readAppScope } from '../common/list-filter';
import { JiraIssuesService } from './jira-issues.service';

/** The editable fields of feedback and error issues, and the searches behind their autocompletes. */
@Controller('jira')
export class JiraController {
  constructor(private readonly issues: JiraIssuesService) {}

  @Get('issues/:issueKey')
  read(@Param('issueKey') issueKey: string): Promise<JiraIssueFields> {
    return this.issues.read(issueKey);
  }

  @Patch('issues/:issueKey')
  update(@Param('issueKey') issueKey: string, @Body() body: unknown): Promise<JiraIssueFields> {
    return this.issues.update(issueKey, body);
  }

  @Post('issues/:issueKey/links')
  addLink(@Param('issueKey') issueKey: string, @Body() body: unknown): Promise<JiraIssueFields> {
    return this.issues.addLink(issueKey, body);
  }

  @Delete('issues/:issueKey/links/:linkId')
  removeLink(@Param('issueKey') issueKey: string, @Param('linkId') linkId: string): Promise<JiraIssueFields> {
    return this.issues.removeLink(issueKey, linkId);
  }

  @Get('issues/:issueKey/choices')
  choices(@Param('issueKey') issueKey: string): Promise<JiraChoices> {
    return this.issues.choices(issueKey);
  }

  @Get('issues/:issueKey/users')
  findUsers(@Param('issueKey') issueKey: string, @Query('q') search?: string): Promise<JiraOption[]> {
    return this.issues.findUsers(issueKey, readSearch(search));
  }

  @Get('labels')
  findLabels(@Query('q') search?: string): Promise<JiraOption[]> {
    return this.issues.findLabels(readSearch(search));
  }

  @Get('epics')
  findEpics(@Query('q') search?: string): Promise<JiraOption[]> {
    return this.issues.findEpics(readSearch(search));
  }

  @Get('linkable-issues')
  findIssues(@Query('q') search?: string): Promise<JiraOption[]> {
    return this.issues.findIssues(readSearch(search));
  }

  @Get('projects')
  findProjects(@Query('q') search?: string): Promise<JiraOption[]> {
    return this.issues.findProjects(readSearch(search));
  }

  @Get('projects/:projectKey/boards')
  findBoards(@Param('projectKey') projectKey: string, @Query('q') search?: string): Promise<JiraOption[]> {
    return this.issues.findBoards(projectKey, readSearch(search));
  }

  @Get('board-links')
  boardLinks(@Query('app') app?: string): Promise<JiraBoardLinks> {
    return this.issues.boardLinks(readAppScope(app));
  }
}

function readSearch(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 100) : '';
}
