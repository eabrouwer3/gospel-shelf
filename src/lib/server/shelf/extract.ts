import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import type { CapturedPage } from '../../api';

/** Parses a page with a `<base>` so Readability resolves relative links and images against `url`. */
export function parsePage(html: string, url: string) {
	const { document } = parseHTML(html);
	const base = document.createElement('base');
	base.setAttribute('href', url);
	document.head?.prepend(base);
	return document;
}

/**
 * Reads the main article from a page's HTML, the way the extension does in the browser.
 * Used for links that arrive without a capture (Claude, feeds, series parts).
 */
export function extractArticle(html: string, url: string): CapturedPage | null {
	const document = parsePage(html, url);
	const article = new Readability(document).parse();
	if (!article?.content) return null;
	return {
		url,
		title: article.title ?? undefined,
		byline: article.byline ?? undefined,
		siteName: article.siteName ?? undefined,
		html: article.content
	};
}
