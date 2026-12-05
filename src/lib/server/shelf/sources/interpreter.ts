import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import { fetchBytes, fetchText } from '../http';
import type { LinkSource } from '../model';
import { loadFragment, sanitize, serialize } from '../xhtml';

export function articleSlug(url: URL) {
	if (url.hostname === 'journal.interpreterfoundation.org') return url.pathname.replace(/\//g, '');
	const match = url.pathname.match(/^\/journal\/([^/]+)\/?$/);
	return match && match[1] !== 'volume' ? match[1] : null;
}

/**
 * Reads the chapter bodies of an EPUB in spine order. Used for Interpreter, which is
 * CC BY-NC-ND: the text is carried over unchanged, only re-wrapped for our book.
 */
export async function readEpubBodies(bytes: Uint8Array): Promise<string[]> {
	const zip = await JSZip.loadAsync(bytes);
	const container = await zip.file('META-INF/container.xml')!.async('string');
	const opfPath = container.match(/full-path="([^"]+)"/)![1];
	const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
	const $opf = cheerio.load(await zip.file(opfPath)!.async('string'), { xml: true });
	const hrefs = new Map(
		$opf('manifest item')
			.toArray()
			.map((item) => [$opf(item).attr('id'), $opf(item).attr('href')])
	);
	const bodies: string[] = [];
	for (const itemref of $opf('spine itemref').toArray()) {
		const href = hrefs.get($opf(itemref).attr('idref'));
		const file = href && zip.file(opfDir + decodeURIComponent(href));
		if (!file) continue;
		bodies.push(
			cheerio
				.load(await file.async('string'), { xml: true })('body')
				.html() ?? ''
		);
	}
	return bodies;
}

/** Fetches the publisher's own EPUB for an Interpreter article page. */
export async function fetchInterpreterArticle(url: URL) {
	const slug = articleSlug(url);
	if (!slug) throw new Error(`Not an Interpreter article: ${url.href}`);
	const $page = loadFragment(await fetchText(`https://interpreterfoundation.org/journal/${slug}`));
	const epubUrl = $page('a[href*="/jnlepub/"]').attr('href');
	if (!epubUrl) throw new Error(`No EPUB link on Interpreter page ${url.href}`);
	return {
		slug,
		title: $page('meta[property="og:title"]').attr('content') ?? $page('h1').first().text().trim(),
		epub: await fetchBytes(epubUrl)
	};
}

export const interpreterLinks: LinkSource = {
	handles(url) {
		return (
			['journal.interpreterfoundation.org', 'interpreterfoundation.org'].includes(url.hostname) &&
			articleSlug(url) !== null
		);
	},
	key(url) {
		return `interpreter:${articleSlug(url)}`;
	},
	async fetch(url) {
		const { title, epub } = await fetchInterpreterArticle(url);
		const $article = loadFragment((await readEpubBodies(epub)).join(''));
		$article('img').remove();
		return {
			title,
			html: sanitize(serialize($article)),
			sourceUrl: url.href,
			group: 'Interpreter'
		};
	}
};
