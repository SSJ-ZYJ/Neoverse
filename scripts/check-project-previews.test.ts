import { expect, test } from 'bun:test';
import { parseBlogFeed } from '../server/utils/project-previews';

const item = (title: string, href = `https://blog.example.com/${title}`) =>
  `<item><title>${title}</title><link>${href}</link></item>`;
const feed = (...items: string[]) => `<rss><channel>${items.join('')}</channel></rss>`;

test('blog preview takes the first four valid posts even if earlier feed items are malformed', () => {
  const preview = parseBlogFeed(
    feed(item('one'), item('broken', 'not-a-url'), item('two'), item('three'), item('four'), item('five')),
  );
  expect(preview.articles.map(({ title }) => title)).toEqual(['one', 'two', 'three', 'four']);
});

test('blog preview does not pad a short feed with empty entries', () => {
  const preview = parseBlogFeed(feed(item('one'), item('broken', 'not-a-url')));
  expect(preview.articles.map(({ href }) => href)).toEqual(['https://blog.example.com/one']);
});
