import { fetchJson, fetchText } from '../http';
import type { LinkSource, Note } from '../model';
import { loadFragment, sanitize, serialize } from '../xhtml';

const origin = 'https://www.fairlatterdaysaints.org';

type WordPressItem = { title: { rendered: string }; content: { rendered: string }; link: string };
type MediaWikiParse = { parse: { title: string; text: string } };

export type SeriesEntry = { url: string; title: string };

/** Reads an ordered series listing (e.g. a FAIR Answers index page) and keeps links whose text starts with `titlePrefix`. */
export function parseSeriesIndex(html: string, titlePrefix: string): SeriesEntry[] {
	const $ = loadFragment(html);
	return $('a[href*="/blog/"]')
		.toArray()
		.map((link) => ({ url: $(link).attr('href') ?? '', text: $(link).text().trim() }))
		.filter(({ text }) => text.startsWith(titlePrefix))
		.map(({ url, text }) => ({
			url: url.split('?')[0],
			title: text.slice(titlePrefix.length).replace(/^[,:\s]+/, '')
		}));
}

/**
 * Strips the parts of a FAIR series post that don't belong in a book chapter: the
 * repeated "Part N" heading and byline at the top, the "Sources in this entry" link
 * list (returned as notes instead), and the author bio after it.
 */
export function cleanSeriesPost(html: string): { html: string; notes: Note[] } {
	const $ = loadFragment(html);
	const opening = $.root().children().slice(0, 6);
	opening
		.filter((_, el) => /^h[1-6]$/.test(el.tagName) && /^(part \d+|by\s)/i.test($(el).text().trim()))
		.remove();

	const sourcesHeading = $('p')
		.filter((_, el) => /^sources (used )?in this entry:?$/i.test($(el).text().trim()))
		.first();
	if (!sourcesHeading.length) return { html: sanitize(serialize($)), notes: [] };

	const notes: Note[] = [];
	for (const block of sourcesHeading.nextAll().toArray()) {
		const links = $(block).find('a[href]');
		const blockText = $(block).text().replace(/\s/g, '');
		if (!blockText) continue;
		if (!links.length || blockText !== links.text().replace(/\s/g, '')) break;
		links.each((_, link) => {
			notes.push({ url: $(link).attr('href') ?? '', text: $(link).text().trim() });
		});
	}
	sourcesHeading.nextAll().remove();
	const divider = sourcesHeading.prev();
	if (/^\*+$/.test(divider.text().trim())) divider.remove();
	sourcesHeading.remove();
	return { html: sanitize(serialize($)), notes };
}

/**
 * Strips FAIR Answers (MediaWiki) navigation: the table of contents, index tables and
 * "learn more" boxes. Collapsible boxes are removed only when they hold no headings or
 * paragraphs, because the site-wide "Back to index" box is left unclosed and wraps
 * the whole article.
 */
export function cleanAnswersPage(html: string) {
	const $ = loadFragment(html);
	$('.navbox, .toc, #toc, .noprint, .mw-editsection, .printfooter, table.table').remove();
	for (const box of $('.mw-collapsible').toArray().reverse()) {
		if (!$(box).find('h2, h3, h4, p').length) $(box).remove();
	}
	return sanitize(serialize($));
}

export async function fetchSeriesIndex(indexUrl: string, titlePrefix: string) {
	return parseSeriesIndex(await fetchText(indexUrl), titlePrefix);
}

async function fetchWordPress(type: 'posts' | 'pages', slug: string) {
	const items = await fetchJson<WordPressItem[]>(
		`${origin}/wp-json/wp/v2/${type}?slug=${encodeURIComponent(slug)}&_fields=title,content,link`
	);
	if (!items.length) throw new Error(`No FAIR ${type} with slug ${slug}`);
	return items[0];
}

export async function fetchBlogPost(url: string) {
	const slug = new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '';
	return fetchWordPress('posts', slug);
}

function decodeTitle(title: string) {
	return loadFragment(title).text().trim();
}

function answersPage(url: URL) {
	const title = url.searchParams.get('title') ?? url.pathname.replace(/^\/answers\//, '');
	return decodeURIComponent(title).replace(/ /g, '_');
}

export const fairLinks: LinkSource = {
	handles(url) {
		return (
			url.hostname === 'www.fairlatterdaysaints.org' &&
			/^\/(blog\/\d{4}|conference\/|answers\/)/.test(url.pathname)
		);
	},
	key(url) {
		return url.pathname.startsWith('/answers/')
			? `fair:answers:${answersPage(url)}`
			: `fair:${url.pathname}`;
	},
	async fetch(url) {
		if (url.pathname.startsWith('/answers/')) {
			const page = answersPage(url);
			const { parse } = await fetchJson<Partial<MediaWikiParse>>(
				`${origin}/answers/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2&disableeditsection=1&redirects=1`
			);
			if (!parse) throw new Error(`No FAIR Answers page ${page}`);
			return {
				title: parse.title,
				html: cleanAnswersPage(parse.text),
				sourceUrl: url.href,
				group: 'FAIR Answers'
			};
		}
		const slug = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
		const item = await fetchWordPress(url.pathname.startsWith('/blog/') ? 'posts' : 'pages', slug);
		return {
			title: decodeTitle(item.title.rendered),
			html: sanitize(item.content.rendered),
			sourceUrl: url.href,
			group: 'FAIR'
		};
	}
};
