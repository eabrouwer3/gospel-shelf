import type { LinkedMode } from '../../api';
import type { Chapter, LinkedArticle, LinkSource, Popup } from './model';
import { chapterFile, linkedArticleFile, notesFile } from './model';
import { escapeXml, loadFragment, sanitize, serialize } from './xhtml';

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

const blockTags =
	'p, div, li, ul, ol, blockquote, section, h1, h2, h3, h4, h5, h6, figure, figcaption';

/** Flattens a passage into one inline run, because Kindle's pop-up shows only a footnote's first paragraph. */
function popupHtml(html: string) {
	const $ = loadFragment(html);
	$('img').remove();
	$('[id]').removeAttr('id');
	$('br').replaceWith(' ');
	$('a').each((_, node) => {
		$(node).replaceWith($(node).contents());
	});
	$(blockTags).each((_, node) => {
		$(node).after(' ').replaceWith($(node).contents());
	});
	return serialize($).replace(/\s+/g, ' ').trim();
}

/** The image file a link points at (directly, through a MediaWiki `File:` page or a Dropbox share), or null. */
function linkedImageUrl(href: string, base: string) {
	const absolute = absoluteUrl(href, base);
	if (!absolute) return null;
	const url = new URL(absolute);
	if (!/\.(png|jpe?g|gif|webp)$/i.test(url.pathname)) return null;
	if (url.hostname.endsWith('dropbox.com')) {
		url.searchParams.delete('dl');
		url.searchParams.set('raw', '1');
	}
	return url.href.replace('/File:', '/Special:FilePath/');
}

export type LinkedBook = { chapters: Chapter[]; linked: LinkedArticle[] };

/** Linked pages longer than this are cut to their opening paragraphs in `excerpts` mode. */
const excerptMaxChars = 4000;
const excerptChars = 1500;

/** Cuts a long page to its opening paragraphs, skipping navigation and other non-paragraph blocks. */
function excerpt(html: string) {
	const $ = loadFragment(html);
	if ($.root().text().length <= excerptMaxChars) return html;
	const opening: string[] = [];
	let kept = 0;
	for (const node of $('p').toArray()) {
		if (kept >= excerptChars) break;
		const text = $(node).text().trim();
		if (!text) continue;
		opening.push(serialize($, node));
		kept += text.length;
	}
	return `${sanitize(opening.join(''))}<p class="origin">Excerpt. The full article is at the address above.</p>`;
}

/**
 * Rewrites a book's links for an e-reader. Links to another chapter point at it;
 * short passages a source can pop up (scripture verses) become pop-up footnotes on
 * the chapter's sources page. In `excerpts` and `full` mode, pages a source handles
 * are pulled into an appendix, one level deep, whole or cut to their opening.
 * Any other link in a chapter stays a web link and gets a numbered note with its
 * address, so readers with no browser can still see where it went; links to an
 * image file also show the image. Pages that fail to fetch are treated like any
 * other web link rather than failing the build.
 */
export async function materializeLinks(
	chapters: Chapter[],
	sources: LinkSource[],
	mode: LinkedMode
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
			if (!url || !match || chapterFileByKey.has(match.key) || firstUrlByKey.has(match.key))
				continue;
			if (mode !== 'none' || match.source.popup?.(url)) firstUrlByKey.set(match.key, url);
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
	const articleByKey = new Map(present.map(({ key, article }) => [key, article]));
	const popupKeys = new Set(
		present
			.filter(({ key, article }) => {
				const url = firstUrlByKey.get(key)!;
				return (
					keyOf(url)!.source.popup?.(url) &&
					loadFragment(article.html).text().length <= popupMaxChars
				);
			})
			.map(({ key }) => key)
	);
	const appendix = mode === 'none' ? [] : present;
	const fileByKey = new Map(appendix.map(({ key }, index) => [key, linkedArticleFile(index)]));
	const titleByKey = new Map(appendix.map(({ key, article }) => [key, article.title]));

	const backByKey = new Map<string, { href: string; title: string }>();

	const rewrite = (
		html: string,
		base: string,
		chapter?: { index: number; popups: Map<string, Popup>; webLinks: Map<string, Popup> }
	) => {
		const $ = loadFragment(html);
		const shownImages = new Set<string>();
		$('a[href]').each((_, node) => {
			const link = $(node);
			const href = link.attr('href') ?? '';
			if (href.startsWith('#')) return;
			const match = keyOf(normalizeUrl(href, base));
			const target = match && (chapterFileByKey.get(match.key) ?? fileByKey.get(match.key));
			const webUrl = absoluteUrl(href, base);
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
			} else if (target) {
				link.attr('href', target);
				if (chapter && fileByKey.has(match.key) && !backByKey.has(match.key)) {
					const id = link.attr('id') ?? `linked-ref-${backByKey.size + 1}`;
					link.attr('id', id);
					backByKey.set(match.key, {
						href: `${chapterFile(chapter.index)}#${id}`,
						title: chapters[chapter.index].title
					});
				}
			} else if (chapter && webUrl) {
				const imageUrl = linkedImageUrl(href, base);
				if (imageUrl && !shownImages.has(imageUrl)) {
					shownImages.add(imageUrl);
					const block = link.closest('p, blockquote');
					const image = `<img src="${escapeXml(imageUrl)}" alt=""/>`;
					if (block.length) block.after(`<p>${image}</p>`);
					else link.after(image);
				}
				let note = chapter.webLinks.get(webUrl);
				const first = !note;
				if (!note) {
					const number = chapter.webLinks.size + 1;
					note = {
						id: `link-${number}`,
						refId: `link-ref-${number}`,
						title: String(number),
						html: `${escapeXml(new URL(webUrl).hostname.replace(/^www\./, ''))}: <a href="${escapeXml(webUrl)}"><span class="url">${escapeXml(webUrl)}</span></a>`
					};
					chapter.webLinks.set(webUrl, note);
				}
				link.attr('href', webUrl);
				link.after(
					`<sup><a href="${notesFile(chapter.index)}#${note.id}"${first ? ` id="${note.refId}"` : ''} epub:type="noteref">${note.title}</a></sup>`
				);
			} else if (link.attr('id')) link.removeAttr('href');
			else link.replaceWith(link.contents());
		});
		return serialize($);
	};

	const rewrittenChapters = chapters.map((chapter, index) => {
		const popups = new Map<string, Popup>();
		const webLinks = new Map<string, Popup>();
		return {
			...chapter,
			html: rewrite(chapter.html, chapter.sourceUrl, { index, popups, webLinks }),
			popups: [...popups.values()],
			webLinks: [...webLinks.values()],
			notes: chapter.notes.map((note) => {
				const match = keyOf(normalizeUrl(note.url, chapter.sourceUrl));
				const bookHref = match && fileByKey.get(match.key);
				return bookHref ? { ...note, bookHref, bookTitle: titleByKey.get(match.key) } : note;
			})
		};
	});
	return {
		chapters: rewrittenChapters,
		linked: appendix.map(({ key, article }) => {
			const html = rewrite(article.html, article.sourceUrl);
			return {
				...article,
				html: mode === 'excerpts' ? excerpt(html) : html,
				back: backByKey.get(key)
			};
		})
	};
}
