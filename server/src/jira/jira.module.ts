import { Global, Logger, Module } from '@nestjs/common';
import { FakeJira } from './fake-jira';
import { HttpJiraClient } from './http-jira-client';
import { JiraClient } from './jira-client';
import { JIRA_CONFIG } from './jira-config';
import { JiraEpics } from './jira-epics';
import { JiraIssuesService } from './jira-issues.service';
import { JiraController } from './jira.controller';

/** Jira when JIRA_URL is set, a fake in-memory Jira otherwise. */
@Global()
@Module({
  controllers: [JiraController],
  providers: [
    JiraIssuesService,
    JiraEpics,
    {
      provide: JiraClient,
      useFactory: (): JiraClient => {
        if (JIRA_CONFIG.url) {
          new Logger('Jira').log(`Using ${JIRA_CONFIG.url}`);
          return new HttpJiraClient();
        }
        return new FakeJira();
      },
    },
  ],
  exports: [JiraClient, JiraEpics, JiraIssuesService],
})
export class JiraModule {}
