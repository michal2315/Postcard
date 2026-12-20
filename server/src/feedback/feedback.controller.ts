import { Body, Controller, Get, Header, Param, Post } from '@nestjs/common';
import type { FeedbackDetail, FeedbackSummary, Triage, TriageUpdate } from '@postcard/shared';
import { ListFilterQuery, type ListFilter } from '../common/list-filter';
import { FeedbackService } from './feedback.service';

@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Get()
  listFeedback(@ListFilterQuery() filter: ListFilter): FeedbackSummary[] {
    return this.feedbackService.listFeedback(filter);
  }

  @Get(':feedbackId')
  getFeedback(@Param('feedbackId') feedbackId: string): FeedbackDetail {
    return this.feedbackService.getFeedback(feedbackId);
  }

  @Get(':feedbackId/screenshot')
  @Header('Content-Type', 'image/svg+xml')
  getScreenshot(@Param('feedbackId') feedbackId: string): string {
    return this.feedbackService.drawScreenshot(feedbackId);
  }

  @Post(':feedbackId/triage')
  updateTriage(@Param('feedbackId') feedbackId: string, @Body() update: TriageUpdate): Triage {
    return this.feedbackService.updateTriage(feedbackId, update);
  }
}
