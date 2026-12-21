import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { ErrorGroup, ErrorGroupDetail, ErrorTriage, ErrorTriageUpdate } from '@postcard/shared';
import { ListFilterQuery, type ListFilter } from '../common/list-filter';
import { ErrorsService } from './errors.service';

@Controller('errors')
export class ErrorsController {
  constructor(private readonly errorsService: ErrorsService) {}

  @Get()
  listErrorGroups(@ListFilterQuery() filter: ListFilter): Promise<ErrorGroup[]> {
    return this.errorsService.listErrorGroups(filter);
  }

  @Get(':fingerprint')
  getErrorGroup(@Param('fingerprint') fingerprint: string, @ListFilterQuery() filter: ListFilter): Promise<ErrorGroupDetail> {
    return this.errorsService.getErrorGroup(fingerprint, filter);
  }

  @Post(':fingerprint/triage')
  updateTriage(@Param('fingerprint') fingerprint: string, @Body() update: ErrorTriageUpdate): Promise<ErrorTriage> {
    return this.errorsService.updateTriage(fingerprint, update);
  }
}
