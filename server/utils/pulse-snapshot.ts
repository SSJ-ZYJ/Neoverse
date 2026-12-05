import { createEmptyPulse } from '#shared/constants';
import type { GithubPulse } from '#shared/types/github';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const keyFor = (authenticated: boolean) => `neoverse:pulse-snapshot-v1:${authenticated ? 'token' : 'public'}`;

export async function storePulseSnapshot(pulse: GithubPulse, authenticated: boolean) {
  if (pulse.source !== 'github' || !pulse.updatedAt) return;
  try {
    await useStorage('cache').setItem(keyFor(authenticated), pulse);
  } catch (error) {
    console.warn('[pulse:snapshot] write failed', error instanceof Error ? error.name : 'unknown');
  }
}

export async function readPulseSnapshot(authenticated: boolean): Promise<GithubPulse> {
  try {
    const snapshot = await useStorage('cache').getItem<GithubPulse>(keyFor(authenticated));
    const age = snapshot?.updatedAt ? Date.now() - Date.parse(snapshot.updatedAt) : Number.NaN;
    if (snapshot?.source === 'github' && age >= 0 && age <= MAX_AGE_MS) return snapshot;
  } catch (error) {
    console.warn('[pulse:snapshot] read failed', error instanceof Error ? error.name : 'unknown');
  }
  return createEmptyPulse();
}
