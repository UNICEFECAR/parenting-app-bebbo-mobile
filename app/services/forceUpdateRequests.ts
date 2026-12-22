import type {ApiJsonArray} from '../redux/sagaMiddleware/sagaActions';

export const contentRequestScope = (request: ApiJsonArray): string => JSON.stringify([
  request.apiEndpoint, request.method, request.saveinDB,
  Object.entries(request.postdata || {}).filter(([key]) => key !== 'datetime')
    .sort(([a], [b]) => a.localeCompare(b)),
]);

/** A full read covers its delta; replacement reads must never have eager twins. */
export function withPendingForceUpdateRequests(
  requests: ApiJsonArray[], pending: ApiJsonArray[],
): ApiJsonArray[] {
  const merged: ApiJsonArray[] = [];
  for (const request of [...pending, ...requests]) {
    const index = merged.findIndex(item => contentRequestScope(item) === contentRequestScope(request));
    if (index < 0) { merged.push(request); continue; }
    const existing = merged[index];
    const full = !existing.postdata?.datetime ? existing : !request.postdata?.datetime ? request : null;
    if (full) {
      merged[index] = {...full, ...(existing.replaceContent || request.replaceContent ? {replaceContent: true} : {})};
    } else if (existing.postdata.datetime !== request.postdata.datetime) {
      merged.push(request);
    } else if (request.replaceContent) merged[index] = {...existing, replaceContent: true};
  }
  return merged;
}
