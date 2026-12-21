import { Module } from '@nestjs/common';
import { FeedbackController } from './feedback.controller';
import { FeedbackService } from './feedback.service';
import { FeedbackIntakeService } from './feedback-intake.service';

@Module({
  controllers: [FeedbackController],
  providers: [FeedbackService, FeedbackIntakeService],
  exports: [FeedbackService],
})
export class FeedbackModule {}
