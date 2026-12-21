import { Module } from '@nestjs/common';
import { FeedbackModule } from '../feedback/feedback.module';
import { ErrorIssues } from './error-issues';
import { ErrorsController } from './errors.controller';
import { ErrorsService } from './errors.service';
import { ErrorJiraSync } from './error-jira-sync';

@Module({
  imports: [FeedbackModule],
  controllers: [ErrorsController],
  providers: [ErrorsService, ErrorIssues, ErrorJiraSync],
  exports: [ErrorsService],
})
export class ErrorsModule {}
