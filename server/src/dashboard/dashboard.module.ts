import { Module } from '@nestjs/common';
import { FeedbackModule } from '../feedback/feedback.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [FeedbackModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
