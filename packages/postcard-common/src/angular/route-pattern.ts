import type { ActivatedRouteSnapshot, Router } from '@angular/router';

/** The current route as its pattern, e.g. /chatrooms/:chatroomId, so errors group across ids. */
export function routePattern(router: Router | null): string {
  if (!router) return stripIds(location.pathname);
  const segments: string[] = [];
  let snapshot: ActivatedRouteSnapshot | null = router.routerState.snapshot.root;
  while (snapshot) {
    const path = snapshot.routeConfig?.path;
    if (path) segments.push(path);
    snapshot = snapshot.firstChild;
  }
  return segments.length ? `/${segments.join('/')}` : stripIds(location.pathname);
}

/** Without a router: numbers and long ids become placeholders. */
function stripIds(path: string): string {
  return path.replace(/\/(\d+|[0-9a-f]{24}|[0-9a-f-]{36})(?=\/|$)/gi, '/:id');
}

/** A URL without its query string or hash, which may hold search terms or tokens. */
export function withoutQuery(url: string): string {
  return url.split(/[?#]/)[0]!;
}
