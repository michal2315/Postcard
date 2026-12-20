import { Controller, Get } from '@nestjs/common';
import type { AiSuggestionEvent, SurveyResponse } from '@postcard/shared';
import { byNewestFirst, matchesListFilter, ListFilterQuery, type ListFilter } from '../common/list-filter';
import { MockDatabase } from '../mock-data/mock-database';

/**
 * The read-only telemetry lists: AI suggestion events and survey responses.
 */
@Controller()
export class TelemetryController {
  constructor(private readonly database: MockDatabase) {}

  @Get('ai-suggestions')
  listAiSuggestionEvents(@ListFilterQuery() filter: ListFilter): AiSuggestionEvent[] {
    return this.database.aiSuggestionEvents.filter((event) => matchesListFilter(event, filter)).sort(byNewestFirst);
  }

  @Get('survey-responses')
  listSurveyResponses(@ListFilterQuery() filter: ListFilter): SurveyResponse[] {
    return this.database.surveyResponses.filter((response) => matchesListFilter(response, filter)).sort(byNewestFirst);
  }
}
