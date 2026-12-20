import type { MetadataRoute } from 'next';
import { href, pages, site } from '@/site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return pages
    .filter((p) => p !== 'join' && p !== 'app' && p !== 's' && p !== 'stop-emails')
    .flatMap((p) => (['en', 'hi'] as const).map((l) => ({ url: site.url + href(l, p) })));
}
