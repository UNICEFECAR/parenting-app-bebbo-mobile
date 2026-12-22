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
    const scope = contentRequestScope(request);
    const index = merged.findIndex(item => contentRequestScope(item) === scope);
    if (index < 0) { merged.push(request); continue; }
    const matching = merged.filter(item => contentRequestScope(item) === scope);
    const full = matching.find(item => !item.postdata?.datetime) ||
      (!request.postdata?.datetime ? request : null);
    if (full) {
      merged[index] = {...full, ...(matching.some(item => item.replaceContent) || request.replaceContent ? {replaceContent: true} : {})};
      // A full read covers every queued cursor for this scope, not just the first.
      for (let cursor = merged.length - 1; cursor > index; cursor--) {
        if (contentRequestScope(merged[cursor]) === scope) merged.splice(cursor, 1);
      }
    } else if (!matching.some(item => item.postdata.datetime === request.postdata.datetime)) {
      merged.push(request);
    } else if (request.replaceContent) {
      const duplicate = merged.findIndex(item => contentRequestScope(item) === scope &&
        item.postdata.datetime === request.postdata.datetime);
      merged[duplicate] = {...merged[duplicate], replaceContent: true};
    }
  }
  return merged;
}
