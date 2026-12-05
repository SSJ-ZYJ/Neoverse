import { createServer } from 'node:net';

const listener = createServer();
await new Promise<void>((resolve, reject) => {
  listener.once('error', reject);
  listener.listen(0, '127.0.0.1', resolve);
});
const address = listener.address();
if (!address || typeof address === 'string') throw new Error('Failed to allocate a preview port.');
const port = address.port;
await new Promise<void>((resolve, reject) => listener.close((error) => (error ? reject(error) : resolve())));

const base = `http://127.0.0.1:${port}/`;
const server = Bun.spawn(['node', '.output/server/index.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
  stdout: 'inherit',
  stderr: 'inherit',
});
try {
  const deadline = Date.now() + 30_000;
  let ready = false;
  while (Date.now() < deadline && server.exitCode === null) {
    try {
      const response = await fetch(new URL('robots.txt', base), { signal: AbortSignal.timeout(1_000) });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Nitro may not have started listening yet.
    }
    await Bun.sleep(100);
  }
  if (!ready) throw new Error('Production SEO preview did not become ready.');
  for (const test of ['test:fouc', 'test:seo', 'test:i18n-preload']) {
    const child = Bun.spawn(['bun', 'run', test], {
      env: { ...process.env, NEOVERSE_TEST_URL: base },
      stdout: 'inherit',
      stderr: 'inherit',
    });
    if ((await child.exited) !== 0) throw new Error(`${test} failed.`);
  }
} finally {
  server.kill();
  await server.exited;
}
