/** Every page in the side navigation. */
export type PageId = AlwaysVisiblePageId | OptionalPageId | AdminPageId;

/** Managing teams and apps. Not about any one app. */
export type AdminPageId = 'admin';

/** These pages make sense for every app. */
export type AlwaysVisiblePageId = 'dashboard' | 'feedback' | 'errors';

/** Pages only some apps have (see the client's page catalog). */
export type OptionalPageId = 'ai-suggestions' | 'alerts' | 'survey';
