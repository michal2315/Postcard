import { Controller, Get, Param } from '@nestjs/common';
import type { AlertsOverview, AlertsTrace } from '@postcard/shared';
import { ListFilterQuery, type ListFilter } from '../common/list-filter';
import { AlertsService } from './alerts.service';

@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  /** `?app=smalltalk|oneshot&from&to` */
  @Get()
  getOverview(@ListFilterQuery() filter: ListFilter): AlertsOverview {
    return this.alertsService.getOverview(filter);
  }

  @Get('trace/:itemId')
  getTrace(@Param('itemId') itemId: string, @ListFilterQuery() filter: ListFilter): AlertsTrace {
    return this.alertsService.getTrace(filter, itemId);
  }
}
