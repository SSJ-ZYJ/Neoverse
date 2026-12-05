import { createEmptyPulse } from '#shared/constants';
import type { ContributionDay, GithubPulse, RecentCommit, RepositoryActivity } from '#shared/types/github';
import { loadPublicRepositoryPulse, type PublicCommitSearchResponse } from '../../utils/github-repository-pulse';
import { storePulseSnapshot } from '../../utils/pulse-snapshot';

const GITHUB_USER = 'SSJ-ZYJ';
const GITHUB_API = 'https://api.github.com';
const RECENT_BRANCH_LIMIT = 4;
const RECENT_COMMIT_LIMIT = 4;
// The search feed returns private repositories too; over-fetch so the
// public-only list still has enough candidates after filtering.
const RECENT_COMMIT_SEARCH_LIMIT = 12;
const REPOSITORY_WINDOW_DAYS = 30;
const GITHUB_REQUEST_TIMEOUT_MS = 5000;
const PULSE_REQUEST_TIMEOUT_MS = 8000;
const GITHUB_DIAGNOSTIC_TIMEOUT_MS = 5000;
const PULSE_LOG_PREFIX = '[pulse:github]';

interface GithubEventResponse {
  type: string;
  repo?: { name: string };
  created_at: string;
  payload?: {
    ref?: string;
    head?: string;
  };
}

interface RecentBranch {
  owner: string;
  repository: string;
  repositoryPath: string;
  ref: string;
  head: string;
}

interface GithubCommitResponse {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { date?: string | null };
    committer?: { date?: string | null };
  };
}

interface GithubCommitSearchResponse {
  items: Array<{
    sha: string;
    html_url: string;
    commit: {
      message: string;
      author?: { date?: string | null };
      committer?: { date?: string | null };
    };
    repository: {
      name: string;
      full_name: string;
      html_url: string;
      private: boolean;
    };
  }>;
}

interface ContributionCalendarResponse {
  totalContributions: number;
  weeks: Array<{
    contributionDays: Array<{ date: string; contributionCount: number; contributionLevel: string }>;
  }>;
}

interface RepositoryContributionResponse {
  repository: {
    name: string;
    url: string;
    isPrivate: boolean;
  };
  contributions: { nodes: Array<{ commitCount: number }> };
}

interface GithubGraphqlError {
  message: string;
  type?: string;
  path?: Array<string | number>;
  extensions?: {
    code?: string;
    type?: string;
  };
}

interface ContributionsGraphqlResponse {
  data?: Record<string, unknown> & {
    user?: {
      year?: {
        contributionCalendar?: ContributionCalendarResponse;
      };
      recent?: {
        commitContributionsByRepository?: RepositoryContributionResponse[];
      };
    };
  };
  errors?: GithubGraphqlError[];
}

interface ViewerGraphqlResponse {
  data?: {
    viewer?: { login: string };
  };
  errors?: GithubGraphqlError[];
}

interface GithubContributionResult {
  contributions: GithubPulse['contributions'] | null;
  graphqlErrors: string[];
}

interface GithubRepositoryPulseResult {
  repositoryPulse: GithubPulse['repositoryPulse'];
  graphqlErrors: string[];
}

interface GithubProbeResult {
  ok: boolean;
  durationMs: number;
  expectedUser?: boolean;
  error?: Record<string, string | number>;
}

const apiHeaders = (token?: string) => ({
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'shenshijun-space',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

const fetchGithub = <T>(
  path: string,
  deadline: AbortSignal,
  token?: string,
  body?: { query: string; variables: Record<string, string> },
) => {
  deadline.throwIfAborted();
  return $fetch<T>(`${GITHUB_API}${path}`, {
    headers: apiHeaders(token),
    signal: AbortSignal.any([deadline, AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS)]),
    retry: 0,
    ...(body ? { method: 'POST', body } : {}),
  });
};

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined;

const sanitizeLogText = (value: string) =>
  value
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer <REDACTED>')
    .replace(/github_pat_[A-Za-z0-9_]+/g, '<REDACTED>')
    .replace(/gh[pousr]_[A-Za-z0-9]+/g, '<REDACTED>')
    .replace(/(github\.com\/settings\/personal-access-tokens\/)\d+/gi, '$1<REDACTED>')
    .slice(0, 280);

const summarizeError = (error: unknown): Record<string, string | number> => {
  const record = asRecord(error);
  const cause = asRecord(record?.cause);
  const summary: Record<string, string | number> = {};
  const name = error instanceof Error ? error.name : typeof record?.name === 'string' ? record.name : undefined;
  const message =
    error instanceof Error ? error.message : typeof record?.message === 'string' ? record.message : undefined;
  const status =
    typeof record?.statusCode === 'number'
      ? record.statusCode
      : typeof record?.status === 'number'
        ? record.status
        : undefined;
  const code =
    typeof record?.code === 'string' ? record.code : typeof cause?.code === 'string' ? cause.code : undefined;

  if (name) summary.name = sanitizeLogText(name);
  if (message) summary.message = sanitizeLogText(message);
  if (status !== undefined) summary.status = status;
  if (code) summary.code = sanitizeLogText(code);
  return summary;
};

const summarizeGraphqlErrors = (errors: GithubGraphqlError[] | undefined) =>
  (errors ?? []).slice(0, 4).map((error) => sanitizeLogText(error.message));

const logPulseDiagnostic = (level: 'info' | 'warn' | 'error', event: string, details: Record<string, unknown>) => {
  const line = `${PULSE_LOG_PREFIX} ${JSON.stringify({ event, ...details })}`;
  console[level](line);
};

const fetchPublicGithub = async <T>(path: string, deadline: AbortSignal, token?: string) => {
  try {
    return await fetchGithub<T>(path, deadline, token);
  } catch (error) {
    const status = asRecord(error)?.statusCode;
    if (!token || (status !== 401 && status !== 403 && status !== 404)) throw error;
    logPulseDiagnostic('warn', 'public_github_auth_failed', {
      path: path.split('?')[0],
      error: summarizeError(error),
    });
    return fetchGithub<T>(path, deadline);
  }
};

const probeGithubRestAuth = async (token: string): Promise<GithubProbeResult> => {
  const startedAt = Date.now();
  try {
    const response = await $fetch<{ login: string }>(`${GITHUB_API}/user`, {
      headers: apiHeaders(token),
      timeout: GITHUB_DIAGNOSTIC_TIMEOUT_MS,
      retry: 0,
    });
    return {
      ok: true,
      durationMs: Date.now() - startedAt,
      expectedUser: response.login === GITHUB_USER,
    };
  } catch (error) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: summarizeError(error),
    };
  }
};

const probeGithubGraphql = async (token: string): Promise<GithubProbeResult> => {
  const startedAt = Date.now();
  try {
    const response = await $fetch<ViewerGraphqlResponse>(`${GITHUB_API}/graphql`, {
      method: 'POST',
      headers: { ...apiHeaders(token), 'Content-Type': 'application/json' },
      body: { query: 'query PulseDiagnosticViewer { viewer { login } }' },
      timeout: GITHUB_DIAGNOSTIC_TIMEOUT_MS,
      retry: 0,
    });
    const errors = summarizeGraphqlErrors(response.errors);
    if (errors.length || !response.data?.viewer) {
      return {
        ok: false,
        durationMs: Date.now() - startedAt,
        error: { message: errors.join(' | ') || 'GitHub GraphQL diagnostic response is missing viewer data' },
      };
    }
    return {
      ok: true,
      durationMs: Date.now() - startedAt,
      expectedUser: response.data.viewer.login === GITHUB_USER,
    };
  } catch (error) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: summarizeError(error),
    };
  }
};

const runGithubFailureProbes = async (token: string) => {
  const [restAuth, minimalGraphql] = await Promise.all([probeGithubRestAuth(token), probeGithubGraphql(token)]);
  return { restAuth, minimalGraphql };
};

const levelForCount = (count: number): ContributionDay['level'] => {
  if (count === 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  if (count <= 7) return 3;
  return 4;
};

const levelFromGithub = (level: string, count: number): ContributionDay['level'] => {
  if (level === 'NONE') return 0;
  if (level === 'FIRST_QUARTILE') return 1;
  if (level === 'SECOND_QUARTILE') return 2;
  if (level === 'THIRD_QUARTILE') return 3;
  if (level === 'FOURTH_QUARTILE') return 4;
  return levelForCount(count);
};

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const calculateLongestStreak = (days: ContributionDay[]) => {
  let longest = 0;
  let current = 0;
  let previousDate: Date | undefined;
  for (const day of [...days].sort((first, second) => first.date.localeCompare(second.date))) {
    const date = new Date(`${day.date}T00:00:00Z`);
    const consecutive = !previousDate || date.getTime() - previousDate.getTime() === 86_400_000;
    current = day.count > 0 ? (consecutive ? current + 1 : 1) : 0;
    longest = Math.max(longest, current);
    previousDate = date;
  }
  return longest;
};

const buildRecentLandscape = (events: GithubEventResponse[], now = new Date()): GithubPulse['contributions'] => {
  if (!events.length) {
    return { total: 0, longestStreak: 0, days: [], scope: 'unavailable', from: null, to: null };
  }

  const counts = new Map<string, number>();
  for (const event of events) {
    const date = event.created_at?.slice(0, 10);
    if (!date) continue;
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }

  const days: ContributionDay[] = [];
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 83));
  for (let index = 0; index < 84; index += 1) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const key = toDateKey(date);
    const count = counts.get(key) ?? 0;
    days.push({ date: key, count, level: levelForCount(count) });
  }

  return {
    total: days.reduce((sum, day) => sum + day.count, 0),
    longestStreak: calculateLongestStreak(days),
    days,
    scope: 'recent',
    from: days[0]?.date ?? null,
    to: days.at(-1)?.date ?? null,
  };
};

const getRecentBranches = (events: GithubEventResponse[]): RecentBranch[] => {
  const branches: RecentBranch[] = [];
  const seen = new Set<string>();

  for (const event of events) {
    const repositoryPath = event.repo?.name;
    const ref = event.payload?.ref;
    const head = event.payload?.head;
    if (event.type !== 'PushEvent' || !repositoryPath || !ref?.startsWith('refs/heads/') || !head) continue;
    const [owner, repository] = repositoryPath.split('/');
    if (!owner || !repository) continue;
    const key = `${repositoryPath}:${ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    branches.push({ owner, repository, repositoryPath, ref, head });
    if (branches.length === RECENT_BRANCH_LIMIT) break;
  }

  return branches;
};

const mergeRecentCommits = (commits: RecentCommit[]) => {
  const unique = new Map<string, RecentCommit>();
  for (const commit of commits) {
    if (!unique.has(commit.id)) unique.set(commit.id, commit);
  }
  return [...unique.values()]
    .sort((first, second) => (Date.parse(second.date) || 0) - (Date.parse(first.date) || 0))
    .slice(0, RECENT_COMMIT_LIMIT);
};

const fetchRecentBranchCommits = (branch: RecentBranch, deadline: AbortSignal, token?: string) => {
  const path = `/repos/${branch.repositoryPath}/commits?sha=${encodeURIComponent(branch.head)}&per_page=${String(RECENT_COMMIT_LIMIT)}`;
  return fetchPublicGithub<GithubCommitResponse[]>(path, deadline, token);
};

// Push events lag behind the repository (GitHub delays the public event feed
// and omits pushes it did not attribute to the user), so a branch head taken
// from the event feed can trail the contribution calendar by days. Commit
// search reads repository data directly and stays aligned with that calendar;
// private hits are dropped to keep the public-only contract. The branch
// fan-out below still contributes non-default-branch pushes, which search
// does not index.
const fetchRecentCommitsFromSearch = async (deadline: AbortSignal, token?: string): Promise<RecentCommit[]> => {
  const path = `/search/commits?q=${encodeURIComponent(`author:${GITHUB_USER}`)}&sort=author-date&order=desc&per_page=${String(RECENT_COMMIT_SEARCH_LIMIT)}`;
  const response = await fetchPublicGithub<GithubCommitSearchResponse>(path, deadline, token);

  return response.items
    .filter((item) => !item.repository.private)
    .map((item) => {
      const date = item.commit.author?.date ?? item.commit.committer?.date;
      if (!date) return null;
      return {
        id: `${item.repository.full_name}:${item.sha}`,
        message: item.commit.message.split('\n')[0]?.trim() || item.sha.slice(0, 7),
        repository: item.repository.name,
        repositoryUrl: item.repository.html_url,
        url: item.html_url,
        date,
      } satisfies RecentCommit;
    })
    .filter((commit): commit is RecentCommit => commit !== null);
};

const fetchRecentCommitsFromBranches = async (
  branches: RecentBranch[],
  deadline: AbortSignal,
  token?: string,
): Promise<RecentCommit[]> => {
  const results = await Promise.allSettled(branches.map((branch) => fetchRecentBranchCommits(branch, deadline, token)));
  const commits: RecentCommit[] = [];

  results.forEach((result, index) => {
    const branch = branches[index];
    if (!branch) return;
    if (result.status === 'rejected') {
      logPulseDiagnostic('warn', 'recent_commits_failed', {
        repository: branch.repositoryPath,
        error: summarizeError(result.reason),
      });
      return;
    }
    for (const commit of result.value) {
      const date = commit.commit.committer?.date ?? commit.commit.author?.date;
      if (!date) continue;
      commits.push({
        id: `${branch.repositoryPath}:${commit.sha}`,
        message: commit.commit.message.split('\n')[0]?.trim() || commit.sha.slice(0, 7),
        repository: branch.repository,
        repositoryUrl: `https://github.com/${branch.repositoryPath}`,
        url: commit.html_url,
        date,
      });
    }
  });

  return mergeRecentCommits(commits);
};

const queryGithubContributions = async (token: string, deadline: AbortSignal): Promise<GithubContributionResult> => {
  const to = new Date();
  const yearFrom = new Date(to);
  yearFrom.setUTCFullYear(yearFrom.getUTCFullYear() - 1);
  yearFrom.setUTCDate(yearFrom.getUTCDate() + 1);
  const query = `query($login:String!,$yearFrom:DateTime!,$to:DateTime!){user(login:$login){year:contributionsCollection(from:$yearFrom,to:$to){contributionCalendar{totalContributions,weeks{contributionDays{date,contributionCount,contributionLevel}}}}}}`;
  const variables = {
    login: GITHUB_USER,
    yearFrom: yearFrom.toISOString(),
    to: to.toISOString(),
  };
  const response = await fetchGithub<ContributionsGraphqlResponse>('/graphql', deadline, token, { query, variables });
  const graphqlErrors = summarizeGraphqlErrors(response.errors);
  const user = response.data?.user;
  if (!user) {
    throw new Error(
      graphqlErrors.length
        ? `GitHub GraphQL response is missing user data: ${graphqlErrors.join(' | ')}`
        : 'GitHub GraphQL response is missing user data',
    );
  }

  const calendar = user.year?.contributionCalendar;
  const days = calendar
    ? calendar.weeks
        .flatMap((week) => week.contributionDays)
        .map((day) => ({
          date: day.date,
          count: day.contributionCount,
          level: levelFromGithub(day.contributionLevel, day.contributionCount),
        }))
    : [];
  const contributions: GithubPulse['contributions'] | null = calendar
    ? {
        total: calendar.totalContributions,
        longestStreak: calculateLongestStreak(days),
        days,
        scope: 'year',
        from: days[0]?.date ?? toDateKey(yearFrom),
        to: days.at(-1)?.date ?? toDateKey(to),
      }
    : null;

  return { contributions, graphqlErrors };
};

const queryGithubRepositoryPulse = async (
  token: string,
  deadline: AbortSignal,
): Promise<GithubRepositoryPulseResult> => {
  const to = new Date();
  const repositoryFrom = new Date(to.getTime() - REPOSITORY_WINDOW_DAYS * 86_400_000);
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){recent:contributionsCollection(from:$from,to:$to){commitContributionsByRepository(maxRepositories:100){repository{name,url,isPrivate},contributions(first:100){nodes{commitCount}}}}}}`;
  const variables = {
    login: GITHUB_USER,
    from: repositoryFrom.toISOString(),
    to: to.toISOString(),
  };
  const response = await fetchGithub<ContributionsGraphqlResponse>('/graphql', deadline, token, { query, variables });
  const graphqlErrors = summarizeGraphqlErrors(response.errors);
  const user = response.data?.user;
  if (!user) {
    throw new Error(
      graphqlErrors.length
        ? `GitHub repository pulse response is missing user data: ${graphqlErrors.join(' | ')}`
        : 'GitHub repository pulse response is missing user data',
    );
  }

  const repositoryGroups = user.recent?.commitContributionsByRepository;
  const repositories: RepositoryActivity[] = Array.isArray(repositoryGroups)
    ? repositoryGroups
        .filter((group) => !group.repository.isPrivate)
        .map((group) => ({
          repository: group.repository.name,
          repositoryUrl: group.repository.url,
          contributions: group.contributions.nodes.reduce((sum, day) => sum + day.commitCount, 0),
        }))
        .filter((repository) => repository.contributions > 0)
        .sort((first, second) => second.contributions - first.contributions)
    : [];
  const repositoryPulse: GithubPulse['repositoryPulse'] = Array.isArray(repositoryGroups)
    ? {
        activeRepositories: repositories.length,
        totalContributions: repositories.reduce((sum, repository) => sum + repository.contributions, 0),
        repositories,
        scope: 'month',
        from: toDateKey(repositoryFrom),
        to: toDateKey(to),
      }
    : createEmptyPulse().repositoryPulse;

  return { repositoryPulse, graphqlErrors };
};

const loadPublicEvents = async (deadline: AbortSignal, token?: string): Promise<GithubEventResponse[]> => {
  const started = Date.now();
  try {
    return await fetchPublicGithub<GithubEventResponse[]>(
      `/users/${GITHUB_USER}/events/public?per_page=100`,
      deadline,
      token,
    );
  } catch (error) {
    logPulseDiagnostic('warn', 'public_events_failed', {
      durationMs: Date.now() - started,
      error: summarizeError(error),
    });
    return [];
  }
};

const loadContributionCalendar = async (token: string, deadline: AbortSignal, scheduleProbes: () => void) => {
  const started = Date.now();
  try {
    const { contributions, graphqlErrors } = await queryGithubContributions(token, deadline);
    logPulseDiagnostic(
      contributions && !graphqlErrors.length ? 'info' : 'warn',
      contributions && !graphqlErrors.length ? 'graphql_success' : 'graphql_partial',
      {
        durationMs: Date.now() - started,
        contributionScope: contributions?.scope ?? 'unavailable',
        contributionDays: contributions?.days.length ?? 0,
        contributionTotal: contributions?.total ?? 0,
        graphqlErrors,
      },
    );
    if (!contributions) scheduleProbes();
    return contributions;
  } catch (error) {
    logPulseDiagnostic('warn', 'graphql_failed', { durationMs: Date.now() - started, error: summarizeError(error) });
    scheduleProbes();
    return null;
  }
};

const loadRepositoryPulse = async (deadline: AbortSignal, token?: string) => {
  if (token) {
    const started = Date.now();
    try {
      const { repositoryPulse, graphqlErrors } = await queryGithubRepositoryPulse(token, deadline);
      logPulseDiagnostic(
        graphqlErrors.length ? 'warn' : 'info',
        graphqlErrors.length ? 'repository_graphql_partial' : 'repository_graphql_success',
        {
          durationMs: Date.now() - started,
          repositoryScope: repositoryPulse.scope,
          repositoryCount: repositoryPulse.repositories.length,
          graphqlErrors,
        },
      );
      if (repositoryPulse.scope !== 'unavailable') return repositoryPulse;
    } catch (error) {
      logPulseDiagnostic('warn', 'repository_graphql_failed', {
        durationMs: Date.now() - started,
        error: summarizeError(error),
      });
    }
  }

  try {
    return await loadPublicRepositoryPulse(
      (query, page) =>
        fetchGithub<PublicCommitSearchResponse>(
          `/search/commits?q=${encodeURIComponent(query)}&per_page=100&page=${String(page)}&sort=author-date&order=desc`,
          deadline,
        ),
      GITHUB_USER,
    );
  } catch (error) {
    logPulseDiagnostic('warn', 'repository_public_search_failed', { error: summarizeError(error) });
    return null;
  }
};

export default defineCachedEventHandler(
  async (event): Promise<GithubPulse> => {
    const token = useRuntimeConfig(event).githubToken || undefined;
    const started = Date.now();
    const deadline = AbortSignal.timeout(PULSE_REQUEST_TIMEOUT_MS);
    try {
      const eventsRequest = loadPublicEvents(deadline, token);
      const [events, calendar, repositories, searchedCommits, branchCommits] = await Promise.all([
        eventsRequest,
        token
          ? loadContributionCalendar(token, deadline, () => {
              event.waitUntil(
                runGithubFailureProbes(token).then((probes) => {
                  logPulseDiagnostic('warn', 'graphql_failure_probes', probes);
                }),
              );
            })
          : null,
        loadRepositoryPulse(deadline, token),
        fetchRecentCommitsFromSearch(deadline, token).catch((error) => {
          logPulseDiagnostic('warn', 'recent_commits_search_failed', { error: summarizeError(error) });
          return [];
        }),
        eventsRequest.then((events) => fetchRecentCommitsFromBranches(getRecentBranches(events), deadline, token)),
      ]);

      const contributions = calendar ?? buildRecentLandscape(events);
      const recentCommits = mergeRecentCommits([...searchedCommits, ...branchCommits]);
      if (contributions.scope !== 'unavailable' || recentCommits.length || repositories) {
        const pulse: GithubPulse = {
          contributions,
          recentCommits,
          repositoryPulse: repositories ?? createEmptyPulse().repositoryPulse,
          source: 'github',
          updatedAt: new Date().toISOString(),
        };
        await storePulseSnapshot(pulse, Boolean(token));
        return pulse;
      }
      logPulseDiagnostic('warn', 'pulse_unavailable', {
        tokenPresent: Boolean(token),
        durationMs: Date.now() - started,
      });
    } catch (error) {
      logPulseDiagnostic('error', 'handler_failed', {
        tokenPresent: Boolean(token),
        durationMs: Date.now() - started,
        error: summarizeError(error),
      });
    }
    // A failed refresh must not pin the unavailable state for the next visitor or Retry.
    setResponseHeader(event, 'Cache-Control', 'no-store');
    return createEmptyPulse();
  },
  {
    getKey: (event) =>
      useRuntimeConfig(event).githubToken ? 'pulse-repository-v6-token' : 'pulse-repository-v6-public',
    maxAge: 120,
    swr: false,
  },
);
