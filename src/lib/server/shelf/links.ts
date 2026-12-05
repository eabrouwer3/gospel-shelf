import type { Chapter, LinkedArticle, LinkSource, Popup } from './model';
import { chapterFile, linkedArticleFile, notesFile } from './model';
import { loadFragment, serialize } from './xhtml';

const trackingParams = ['fbclid', 'gclid', 'utm_source', 'utm_medium', 'utm_campaign', 'clang'];
const hostAliases: Record<string, string> = {
	'fairlatterdaysaints.org': 'www.fairlatterdaysaints.org',
	'fairmormon.org': 'www.fairlatterdaysaints.org',
	'www.fairmormon.org': 'www.fairlatterdaysaints.org',
	'churchofjesuschrist.org': 'www.churchofjesuschrist.org',
	'lds.org': 'www.churchofjesuschrist.org',
	'www.lds.org': 'www.churchofjesuschrist.org'
};

export function normalizeUrl(href: string, base?: string): URL | null {
	try {
		const url = new URL(href.trim(), base);
		if (!['http:', 'https:'].includes(url.protocol)) return null;
		url.protocol = 'https:';
		url.hostname = hostAliases[url.hostname] ?? url.hostname;
		url.hash = '';
		for (const param of trackingParams) url.searchParams.delete(param);
		return url;
	} catch {
		return null;
	}
}

/**
 * A link made absolute as written (unlike `normalizeUrl`, which upgrades to https for
 * matching), without its fragment; '' for non-web links. Use it for URLs to fetch.
 */
export function absoluteUrl(href: string, base: string) {
	if (!normalizeUrl(href, base)) return '';
	const url = new URL(href.trim(), base);
	url.hash = '';
	return url.href;
}

/** Scripture passages up to this many characters pop up in place instead of jumping to the appendix. */
const popupMaxChars = 1500;

function popupHtml(html: string) {
	const $ = loadFragment(html);
	$('img').remove();
	$('[id]').removeAttr('id');
	$('a').each((_, link) => {
		$(link).replaceWith($(link).contents());
	});
	return serialize($);
}

export type LinkedBook = { chapters: Chapter[]; linked: LinkedArticle[] };

/**
 * Pulls the pages a book links to into an appendix, one level deep. Links any
 * source handles point into the book; every other outbound link becomes plain
 * text, since an e-reader with its browser locked down can't follow it. Pages that
 * fail to fetch are left as plain text rather than failing the build. Short scripture
 * passages linked from a chapter also become pop-up footnotes on that chapter's
 * sources page, so the verse shows in place on readers that support EPUB footnotes.
 * Links to a page that is itself a chapter of the book point at that chapter.
 */
export async function materializeLinks(
	chapters: Chapter[],
	sources: LinkSource[]
): Promise<LinkedBook> {
	const firstUrlByKey = new Map<string, URL>();
	const keyOf = (url: URL | null) => {
		if (!url) return null;
		const source = sources.find((candidate) => candidate.handles(url));
		return source ? { source, key: source.key(url) } : null;
	};

	const chapterFileByKey = new Map<string, string>();
	chapters.forEach((chapter, index) => {
		const match = keyOf(normalizeUrl(chapter.sourceUrl));
		if (match) chapterFileByKey.set(match.key, chapterFile(index));
	});

	for (const chapter of chapters) {
		const $ = loadFragment(chapter.html);
		const hrefs = [
			...$('a[href]')
				.toArray()
				.map((link) => $(link).attr('href') ?? ''),
			...chapter.notes.map((note) => note.url)
		];
		for (const href of hrefs) {
			const url = normalizeUrl(href, chapter.sourceUrl);
			const match = keyOf(url);
			if (url && match && !chapterFileByKey.has(match.key) && !firstUrlByKey.has(match.key))
				firstUrlByKey.set(match.key, url);
		}
	}

	const fetched = await Promise.all(
		[...firstUrlByKey].map(async ([key, url]) => {
			try {
				const article = await keyOf(url)!.source.fetch(url);
				if (!loadFragment(article.html).text().trim()) throw new Error('no article text');
				return { key, article };
			} catch (error) {
				console.warn(`Skipping linked page ${url.href}: ${(error as Error).message}`);
				return null;
			}
		})
	);
	const present = fetched.filter((entry) => entry !== null);
	const fileByKey = new Map(present.map(({ key }, index) => [key, linkedArticleFile(index)]));
	const titleByKey = new Map(present.map(({ key, article }) => [key, article.title]));

	const articleByKey = new Map(present.map(({ key, article }) => [key, article]));
	const popupKeys = new Set(
		present
			.filter(
				({ article }) =>
					article.group === 'Scriptures' &&
					loadFragment(article.html).text().length <= popupMaxChars
			)
			.map(({ key }) => key)
	);

	const rewrite = (
		html: string,
		base: string,
		chapter?: { index: number; popups: Map<string, Popup> }
	) => {
		const $ = loadFragment(html);
		$('a[href]').each((_, node) => {
			const link = $(node);
			const href = link.attr('href') ?? '';
			if (href.startsWith('#')) return;
			const match = keyOf(normalizeUrl(href, base));
			const target = match && (chapterFileByKey.get(match.key) ?? fileByKey.get(match.key));
			if (chapter && match && popupKeys.has(match.key)) {
				let popup = chapter.popups.get(match.key);
				if (!popup) {
					const number = chapter.popups.size + 1;
					popup = {
						id: `fn-${number}`,
						refId: link.attr('id') ?? `ref-${number}`,
						title: articleByKey.get(match.key)!.title,
						html: popupHtml(articleByKey.get(match.key)!.html)
					};
					chapter.popups.set(match.key, popup);
					link.attr('id', popup.refId);
				}
				link.attr('href', `${notesFile(chapter.index)}#${popup.id}`).attr('epub:type', 'noteref');
			} else if (target) link.attr('href', target);
			else if (link.attr('id')) link.removeAttr('href');
			else link.replaceWith(link.contents());
		});
		return serialize($);
	};

	return {
		chapters: chapters.map((chapter, index) => {
			const popups = new Map<string, Popup>();
			return {
				...chapter,
				html: rewrite(chapter.html, chapter.sourceUrl, { index, popups }),
				popups: [...popups.values()],
				notes: chapter.notes.map((note) => {
					const match = keyOf(normalizeUrl(note.url, chapter.sourceUrl));
					const bookHref = match && fileByKey.get(match.key);
					return bookHref ? { ...note, bookHref, bookTitle: titleByKey.get(match.key) } : note;
				})
			};
		}),
		linked: present.map(({ article }) => ({
			...article,
			html: rewrite(article.html, article.sourceUrl)
		}))
	};
}
