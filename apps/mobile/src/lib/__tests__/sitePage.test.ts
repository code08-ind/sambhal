import { config, sitePage } from '../config';

test('every page the app opens is marked, so the website leaves out its prices', () => {
  (config as { siteUrl: string }).siteUrl = 'https://site.example';
  expect(sitePage('en', 'terms')).toBe('https://site.example/terms?from=app');
  expect(sitePage('hi', 'privacy')).toBe('https://site.example/hi/privacy?from=app');
  expect(sitePage('en', 'feedback?about=x#top')).toBe(
    'https://site.example/feedback?about=x&from=app#top',
  );
});
