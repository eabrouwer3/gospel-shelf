import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { CapturedPage, Feed } from '../../api';
import { fetchText } from './http';
import { absoluteUrl } from './links';
import { loadFragment } from './xhtml';

export type FeedItem = CapturedPage & { id: string };
export type ParsedFeed = { title: string; items: FeedItem[] };

/**
 * Reads RSS 2.0 or Atom. Only full-text content (`content:encoded`, Atom `content`) is
 * kept as the item's HTML; summaries are dropped so the article is read from its page.
 * Returns null when the document isn't a feed.
 */
export function parseFeed(xml: string, feedUrl: string): ParsedFeed | null {
	const $ = cheerio.load(xml, { xml: true });
	const text = (element: cheerio.Cheerio<AnyNode>, selector: string) =>
		element.find(selector).first().text().trim();
	const absolute = (href: string) => absoluteUrl(href, feedUrl);

	if ($('rss channel, rdf\\:RDF').length) {
		const items = $('item')
			.toArray()
			.map((node) => {
				const item = $(node);
				const url = absolute(text(item, 'link'));
				return {
					id: text(item, 'guid') || url,
					url,
					title: text(item, 'title'),
					html: text(item, 'content\\:encoded') || undefined
				};
			});
		return { title: text($('channel'), 'title'), items: valid(items) };
	}
	if ($('feed').length) {
		const items = $('feed > entry')
			.toArray()
			.map((node) => {
				const entry = $(node);
				const link =
					entry.find('link[rel="alternate"]').attr('href') ??
					entry.find('link:not([rel])').attr('href') ??
					'';
				const url = absolute(link);
				return {
					id: text(entry, 'id') || url,
					url,
					title: text(entry, 'title'),
					html: text(entry, 'content') || undefined
				};
			});
		return { title: $('feed > title').first().text().trim(), items: valid(items) };
	}
	return null;
}

function valid(items: FeedItem[]) {
	return items.filter((item) => item.url && item.id);
}

/** The feeds a page advertises with `<link rel="alternate">`. */
export function advertisedFeeds(html: string, pageUrl: string): Feed[] {
	const $ = loadFragment(html);
	return $(
		'link[rel~="alternate"][type="application/rss+xml"], link[rel~="alternate"][type="application/atom+xml"]'
	)
		.toArray()
		.map((link) => ({
			url: absoluteUrl($(link).attr('href') ?? '', pageUrl),
			title: $(link).attr('title') ?? ''
		}))
		.filter((feed) => feed.url);
}

/** Fetches a feed, refreshed hourly. Given a web page instead, follows the first feed it advertises. */
export async function fetchFeed(url: string): Promise<ParsedFeed & { url: string }> {
	const body = await fetchText(url, { maxAgeSeconds: 60 * 60 });
	const feed = parseFeed(body, url);
	if (feed) return { ...feed, url };
	const [advertised] = advertisedFeeds(body, url);
	const linked =
		advertised &&
		parseFeed(await fetchText(advertised.url, { maxAgeSeconds: 60 * 60 }), advertised.url);
	if (!linked) throw new Error(`No RSS or Atom feed found at ${url}`);
	return { ...linked, url: advertised.url };
}
