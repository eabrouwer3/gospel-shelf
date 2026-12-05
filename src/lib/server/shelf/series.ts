import type { PageLink } from '../../api';
import { absoluteUrl, normalizeUrl } from './links';
import { loadFragment } from './xhtml';

export type Series = { title: string; parts: { url: string; title: string }[] };

const partPattern =
	/\b(?:part|pt\.?|chapter|episode|ep\.?|lesson|installment|no\.?)\s*(\d{1,3})\b|#(\d{1,3})\b|\(?\b(\d{1,3})\s+of\s+\d{1,3}\b\)?/i;
const separators = /^[\s,:;|·–—-]+|[\s,:;|·–—-]+$/g;
const minParts = 3;

/** Splits "Series Name, Part 3: Subtitle" into the series name and the part number. */
export function splitPart(text: string) {
	const match = partPattern.exec(text);
	if (!match) return null;
	const base = text.slice(0, match.index).replace(separators, '');
	return { base, key: base.toLowerCase(), number: Number(match[1] ?? match[2] ?? match[3]) };
}

/** Collects the links on a page, absolute and with their visible text, for `detectSeries`. */
export function pageLinks(html: string, url: string): PageLink[] {
	const $ = loadFragment(html);
	return $('a[href]')
		.toArray()
		.map((link) => ({
			url: absoluteUrl($(link).attr('href') ?? '', url),
			text: $(link).text().replace(/\s+/g, ' ').trim()
		}))
		.filter((link) => link.url && link.text);
}

/**
 * Finds the numbered series a page belongs to (or lists, on an index page) from the
 * links on it: same-site links whose text reads "Name, Part N" (or "N of M", "#N")
 * with the same name. The page's own title counts as a part when no link names it. Needs at least three parts.
 */
export function detectSeries(pageUrl: string, pageTitle: string, links: PageLink[]) {
	const host = normalizeUrl(pageUrl)?.hostname;
	type Part = { url: string; text: string; base: string };
	const groups = new Map<string, Map<number, Part>>();
	const add = (url: string, text: string) => {
		const part = splitPart(text);
		const normalized = normalizeUrl(url);
		if (!part || !normalized || normalized.hostname !== host) return;
		const group = groups.get(part.key) ?? new Map<number, Part>();
		if (!group.has(part.number)) group.set(part.number, { url, text, base: part.base });
		groups.set(part.key, group);
	};
	for (const link of links) add(link.url, link.text);
	add(pageUrl, pageTitle);

	const own = splitPart(pageTitle)?.key;
	const [best] = [...groups]
		.filter(([, parts]) => parts.size >= minParts)
		.sort(([keyA, a], [keyB, b]) => Number(keyB === own) - Number(keyA === own) || b.size - a.size);
	if (!best) return null;
	const parts = [...best[1]].sort(([a], [b]) => a - b).map(([, part]) => part);
	const title = parts[0].base || pageTitle.replace(partPattern, '').replace(separators, '');
	return {
		title,
		parts: parts.map((part) => ({
			url: part.url,
			title: (part.base ? part.text.slice(part.base.length) : part.text).replace(separators, '')
		}))
	} satisfies Series;
}
