import { createEmptyPulse } from '#shared/constants';
import type { GithubPulse } from '#shared/types/github';

export function useGithubPulse() {
  return useFetch<GithubPulse>('/api/github/pulse', {
    key: 'neoverse-github-pulse',
    // Render the Pulse shell without putting GitHub on the SSR critical path.
    server: false,
    default: () => createEmptyPulse(),
    // Let the HTTP cache decide freshness on each visit, not the previous Nuxt payload.
    getCachedData: () => undefined,
  });
}
