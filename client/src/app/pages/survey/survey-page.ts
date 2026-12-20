import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import type { SurveyResponse } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { BarList, type BarListItem } from '../../shared/bar-list/bar-list';
import { RandomPostcard } from '../../shared/random-postcard/random-postcard';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';

interface QuestionSummary {
  question: string;
  answerCounts: BarListItem[];
}

/** Survey answers, counted per question. */
@Component({
  selector: 'pc-survey-page',
  imports: [BarList, PostcardLoader, RandomPostcard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-content">
      <div class="page-header">
        <h1 class="page-title">Survey</h1>
        <span class="muted">{{ responsesResource.value()?.length ?? 0 }} responses</span>
      </div>
      <div class="questions">
        @for (summary of questionSummaries(); track summary.question) {
          <section class="card question">
            <h2 class="question-title">{{ summary.question }}</h2>
            <pc-bar-list [items]="summary.answerCounts" />
          </section>
        } @empty {
          @if (responsesResource.status() === 'loading') {
            <pc-postcard-loader />
          } @else {
            <pc-random-postcard kind="no-results" />
          }
        }
      </div>
    </div>
  `,
  styles: `
    .questions { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 12px; }
    .question { padding: 14px 16px; }
    .question-title { font-size: 14px; margin-bottom: 10px; }
  `,
})
export class SurveyPage {
  private readonly listQuery = injectListQuery();

  protected readonly responsesResource = httpResource<SurveyResponse[]>(() => ({
    url: '/api/survey-responses',
    params: this.listQuery(),
  }));

  protected readonly questionSummaries = computed<QuestionSummary[]>(() => {
    const countsByQuestion = new Map<string, Map<string, number>>();
    for (const response of this.responsesResource.value() ?? []) {
      for (const { question, answer } of response.answers) {
        const answerCounts = countsByQuestion.get(question) ?? new Map<string, number>();
        answerCounts.set(answer, (answerCounts.get(answer) ?? 0) + 1);
        countsByQuestion.set(question, answerCounts);
      }
    }
    return [...countsByQuestion.entries()].map(([question, answerCounts]) => ({
      question,
      answerCounts: [...answerCounts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((first, second) => second.count - first.count),
    }));
  });

  constructor() {
    reloadOnRefresh(this.responsesResource);
  }
}
