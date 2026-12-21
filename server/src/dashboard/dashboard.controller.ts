import { Controller, Get } from '@nestjs/common';
import type { DashboardSummary } from '@postcard/shared';
import { ListFilterQuery, type ListFilter } from '../common/list-filter';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getSummary(@ListFilterQuery() filter: ListFilter): Promise<DashboardSummary> {
    return this.dashboardService.getSummary(filter);
  }
}
