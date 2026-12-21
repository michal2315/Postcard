import { Body, Controller, Get, HttpCode, Param, Post, StreamableFile } from '@nestjs/common';
import type { FeedbackDetail, FeedbackSummary, Triage, TriageUpdate } from '@postcard/shared';
import type { FeedbackReceipt } from 'postcard-common';
import { ListFilterQuery, type ListFilter } from '../common/list-filter';
import { FeedbackIntakeService } from './feedback-intake.service';
import { FeedbackService } from './feedback.service';

/** Feedback items are Jira issues; `:feedbackId` is the issue key, e.g. PC-12. */
@Controller('feedback')
export class FeedbackController {
  constructor(
    private readonly feedbackService: FeedbackService,
    private readonly intake: FeedbackIntakeService,
  ) {}

  /** From the feedback widget in the apps: opens a Jira issue and answers with its key. */
  @Post()
  @HttpCode(201)
  submitFeedback(@Body() submission: unknown): Promise<FeedbackReceipt> {
    return this.intake.submit(submission);
  }

  @Get()
  listFeedback(@ListFilterQuery() filter: ListFilter): Promise<FeedbackSummary[]> {
    return this.feedbackService.listFeedback(filter);
  }

  @Get(':feedbackId')
  getFeedback(@Param('feedbackId') feedbackId: string): Promise<FeedbackDetail> {
    return this.feedbackService.getFeedback(feedbackId);
  }

  /** The screenshot attached to the issue. */
  @Get(':feedbackId/screenshot')
  async getScreenshot(@Param('feedbackId') feedbackId: string): Promise<StreamableFile> {
    const { contentType, content } = await this.feedbackService.screenshot(feedbackId);
    return new StreamableFile(content, { type: contentType });
  }

  @Post(':feedbackId/triage')
  updateTriage(@Param('feedbackId') feedbackId: string, @Body() update: TriageUpdate): Promise<Triage> {
    return this.feedbackService.updateTriage(feedbackId, update);
  }
}
