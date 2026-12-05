import { readPulseSnapshot } from '../../../utils/pulse-snapshot';

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store');
  return readPulseSnapshot(Boolean(useRuntimeConfig(event).githubToken));
});
