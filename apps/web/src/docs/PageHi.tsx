'use client';
// In the browser's code, with the search box's text: as page data, the text would come twice, in more
// scripts than the page's security header can name (scripts/headers.mjs)
import { DocsPage } from '@/components/DocsPage';
import { groups } from './hi';

export const Docs = () => <DocsPage lang="hi" groups={groups} />;
