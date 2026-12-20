import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  FeedbackDetail,
  FeedbackSummary,
  Triage,
  TriageStatus,
  TriageUpdate,
} from '@postcard/shared';
import { byNewestFirst, matchesListFilter, type ListFilter } from '../common/list-filter';
import { MockDatabase } from '../mock-data/mock-database';
import { drawMockScreenshot } from '../mock-data/mock-screenshot';

const TRIAGE_STATUSES: readonly TriageStatus[] = [null, 'blocked', 'needs-product', 'in-progress', 'done'];

@Injectable()
export class FeedbackService {
  constructor(private readonly database: MockDatabase) {}

  listFeedback(filter: ListFilter): FeedbackSummary[] {
    return this.database.feedback
      .filter((feedback) => matchesListFilter(feedback, filter))
      .sort(byNewestFirst)
      .map(toFeedbackSummary);
  }

  getFeedback(feedbackId: string): FeedbackDetail {
    const feedback = this.database.feedback.find((candidate) => candidate.id === feedbackId);
    if (!feedback) {
      throw new NotFoundException(`No feedback with id ${feedbackId}`);
    }
    return feedback;
  }

  drawScreenshot(feedbackId: string): string {
    const feedback = this.getFeedback(feedbackId);
    if (!feedback.hasScreenshot) {
      throw new NotFoundException('This feedback has no screenshot');
    }
    return drawMockScreenshot(feedback);
  }

  updateTriage(feedbackId: string, update: TriageUpdate): Triage {
    const triage = this.getFeedback(feedbackId).triage;

    if (update.status !== undefined) {
      if (!TRIAGE_STATUSES.includes(update.status)) {
        throw new BadRequestException(`Unknown status "${update.status}"`);
      }
      triage.status = update.status;
      triage.handledAt = update.status === 'done' ? new Date().toISOString() : null;
    }
    return triage;
  }
}

function toFeedbackSummary(feedback: FeedbackDetail): FeedbackSummary {
  const { userAgent: _userAgent, context: _context, ...summary } = feedback;
  return summary;
}
