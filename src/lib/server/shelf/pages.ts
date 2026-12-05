import type { CapturedPage } from '../../api';
import { extractArticle } from './extract';
import { fetchText } from './http';
import { normalizeUrl } from './links';
import type { Chapter, LinkSource } from './model';
import { escapeXml, loadFragment, sanitize, serialize } from './xhtml';

const maxPages = 100;

/** Reads the `pages` param the extension sends: a JSON list of captured pages. */
export function parseCapturedPages(json: string): CapturedPage[] {
	const value: unknown = JSON.parse(json);
	if (!Array.isArray(value) || !value.length || value.length > maxPages)
		throw new Error(`Send between 1 and ${maxPages} pages`);
	return value.map((entry: Record<string, unknown>) => {
		const text = (key: string) => (typeof entry[key] === 'string' ? entry[key] : undefined);
		const url = text('url');
		if (!url || !normalizeUrl(url)) throw new Error('Every page needs an http(s) url');
		return {
			url,
			title: text('title'),
			byline: text('byline'),
			siteName: text('siteName'),
			html: text('html')
		};
	});
}

function withoutEmpty(page: CapturedPage) {
	return Object.fromEntries(Object.entries(page).filter(([, value]) => value)) as CapturedPage;
}

/** Drops a trailing " | Site Name" or " - Site Name" that page titles often carry. */
function withoutSiteName(title: string, siteName?: string) {
	if (!siteName) return title;
	const stripped = title.replace(/\s+[|\-–—·:]\s+([^|\-–—·:]+)$/, (suffix, name: string) =>
		name.trim().toLowerCase() === siteName.trim().toLowerCase() ? '' : suffix
	);
	return stripped || title;
}

function withoutRepeatedTitle(html: string, title: string) {
	const $ = loadFragment(html);
	const first = $('h1, h2').first();
	const squash = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
	if (first.length && squash(first.text()) === squash(title)) first.remove();
	return serialize($);
}

/**
 * Turns one page into a chapter. A site adapter that handles the URL always wins, since
 * it reads the publisher's API and cleans the page properly (and keeps NoDerivatives text
 * unchanged); otherwise the article the extension captured, or else the article read
 * from the fetched page.
 */
export async function pageChapter(page: CapturedPage, sources: LinkSource[]): Promise<Chapter> {
	const url = normalizeUrl(page.url);
	if (!url) throw new Error(`Not a web page: ${page.url}`);
	const source = sources.find((candidate) => candidate.handles(url));
	if (source) {
		const article = await source.fetch(url);
		return { title: article.title, html: article.html, sourceUrl: page.url, notes: [] };
	}
	if (!page.html) {
		const extracted = extractArticle(await fetchText(page.url), page.url);
		if (!extracted) throw new Error(`Couldn’t find an article on ${page.url}`);
		page = { ...extracted, ...withoutEmpty(page) };
	}
	const title = withoutSiteName(page.title?.trim() || url.hostname, page.siteName);
	const body = withoutRepeatedTitle(page.html ?? '', title);
	const bylineShown = page.byline && loadFragment(body).text().includes(page.byline);
	const byline = page.byline && !bylineShown ? `<p><em>${escapeXml(page.byline)}</em></p>` : '';
	return {
		title,
		html: sanitize(byline + body),
		sourceUrl: page.url,
		notes: []
	};
}
