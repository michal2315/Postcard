import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { FakeJira } from '../jira/fake-jira';
import { seedErrorStatuses, seedFeedback } from '../jira/fake-jira-seeder';
import { JiraClient } from '../jira/jira-client';
import { JIRA_CONFIG } from '../jira/jira-config';
import { MockDatabase } from '../mock-data/mock-database';
import { TeamsService } from '../teams/teams.service';
import { ErrorIssues } from './error-issues';
import { ErrorsService } from './errors.service';

/** Runs the error sync when the server starts and every few minutes after. */
@Injectable()
export class ErrorJiraSync implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Jira sync');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly errors: ErrorsService,
    private readonly issues: ErrorIssues,
    private readonly jira: JiraClient,
    private readonly database: MockDatabase,
    private readonly teams: TeamsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Postcard still starts when the teams can't be read; the sync tries again later.
    const projectKey = (await this.teams.projectKeys().catch(() => []))[0];
    if (this.jira instanceof FakeJira && projectKey) {
      await seedFeedback(this.jira, this.database, projectKey);
      // All the mock history, so every mock status has an issue to sit on.
      await this.errors.syncToJira(null);
      await seedErrorStatuses(this.jira, this.database.errorTriage, await this.issues.byFingerprint());
      this.issues.forget();
    }
    await this.run();
    this.timer = setInterval(() => void this.run(), JIRA_CONFIG.errorSyncMinutes * 60_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const { opened, reopened } = await this.errors.syncToJira();
      if (opened || reopened) this.logger.log(`Opened ${opened} error issues, reopened ${reopened}`);
    } catch (error) {
      // Jira or Elasticsearch being down shouldn't stop Postcard; the next run tries again.
      this.logger.error(`Sync failed: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
