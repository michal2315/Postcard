import type { Routes } from '@angular/router';
import type { PageId } from '@postcard/shared';

/** Every page route carries its PageId, so the shell knows which page is open. */
export interface PageRouteData {
  pageId: PageId;
}

function pageData(pageId: PageId): PageRouteData {
  return { pageId };
}

export const APP_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'feedback' },
  {
    path: 'dashboard',
    data: pageData('dashboard'),
    loadComponent: () => import('./pages/dashboard/dashboard-page').then((module) => module.DashboardPage),
  },
  {
    path: 'feedback',
    data: pageData('feedback'),
    loadComponent: () => import('./pages/feedback/feedback-page').then((module) => module.FeedbackPage),
  },
  {
    path: 'errors',
    data: pageData('errors'),
    loadComponent: () => import('./pages/errors/errors-page').then((module) => module.ErrorsPage),
  },
  {
    path: 'alerts',
    data: pageData('alerts'),
    loadComponent: () => import('./pages/alerts/alerts-page').then((module) => module.AlertsPage),
  },
  {
    path: 'ai-suggestions',
    data: pageData('ai-suggestions'),
    loadComponent: () => import('./pages/ai-suggestions/ai-suggestions-page').then((module) => module.AiSuggestionsPage),
  },
  {
    path: 'survey',
    data: pageData('survey'),
    loadComponent: () => import('./pages/survey/survey-page').then((module) => module.SurveyPage),
  },
  {
    path: 'admin',
    data: pageData('admin'),
    loadComponent: () => import('./pages/admin/admin-page').then((module) => module.AdminPage),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found-page').then((module) => module.NotFoundPage),
  },
];
