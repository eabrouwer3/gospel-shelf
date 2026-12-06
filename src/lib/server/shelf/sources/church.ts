import { fetchJson, fetchText } from '../http';
import type { Chapter, LinkSource } from '../model';
import { escapeXml, loadFragment, sanitize, serialize } from '../xhtml';

type StudyFootnote = { id: string; marker: string; text: string };
type StudyPage = {
	meta: { title: string };
	content: { body: string; footnotes?: Record<string, StudyFootnote> };
};

type TocEntry = {
	content?: { uri: string; title: string };
	section?: { title?: string; entries?: TocEntry[] };
};
type Toc = { title: string; uri: string; entries: TocEntry[] };

export type StudyReference = { uri: string; verses: number[] };

const origin = 'https://www.churchofjesuschrist.org';
const imageWidth = 1000;

function expandVerses(spec: string): number[] {
	return spec
		.replace(/p/g, '')
		.split(',')
		.flatMap((part) => {
			const [start, end = start] = part.split(/[-–]/).map(Number);
			if (!start || !end || end < start) return [];
			return Array.from({ length: end - start + 1 }, (_, i) => start + i);
		});
}

/**
 * Reads the content URI and any cited verses from a churchofjesuschrist.org study link.
 * Verses come either from the last path segment (`/alma/18.24-28`) or the `id` query (`id=p27,p30`).
 */
export function parseStudyUrl(url: URL): StudyReference | null {
	if (!url.pathname.startsWith('/study/')) return null;
	const segments = url.pathname.slice('/study'.length).split('/');
	const [last, verseSpec] = decodeURIComponent(segments.pop() ?? '').split('.');
	const idSpec = url.searchParams.get('id');
	return {
		uri: [...segments, last].join('/'),
		verses: expandVerses(verseSpec ?? idSpec ?? '')
	};
}

function formatVerses(verses: number[]) {
	const ranges: string[] = [];
	for (let i = 0; i < verses.length; i++) {
		const start = verses[i];
		while (verses[i + 1] === verses[i] + 1) i++;
		ranges.push(start === verses[i] ? `${start}` : `${start}–${verses[i]}`);
	}
	return ranges.join(', ');
}

/**
 * Turns a study page into book XHTML: just the cited verses for scripture, or the whole
 * page. Whole pages keep their byline, kicker and chapter summary, and their numbered
 * footnotes; scripture study notes (the a/b/c cross-reference markers) are dropped.
 */
export function renderStudyPage(page: StudyPage, verses: number[]) {
	const $ = loadFragment(page.content.body);
	$('p.reference, p.short-reference, p.title-number, header h1').remove();
	$('a.study-note-ref').each((_, ref) => {
		$(ref).replaceWith($(ref).text());
	});
	if (verses.length) {
		const wanted = new Set(verses.map((verse) => `p${verse}`));
		const html = $('p.verse')
			.filter((_, verse) => wanted.has($(verse).attr('id') ?? ''))
			.toArray()
			.map((verse) => serialize($, verse))
			.join('');
		return { title: `${page.meta.title}:${formatVerses(verses)}`, html: sanitize(html) };
	}

	$('header').each((_, header) => {
		$(header).replaceWith($(header).contents());
	});
	$('p.study-summary, p.kicker').each((_, summary) => {
		$(summary).html(`<em>${$(summary).html() ?? ''}</em>`);
	});
	$('img').each((_, image) => {
		const src = $(image).attr('src') ?? '';
		$(image).attr(
			'src',
			src.replace(/\/full\/[^/]+\/0\/default/, `/full/!${imageWidth},/0/default`)
		);
	});
	const referenced = new Set(
		$('a.note-ref')
			.toArray()
			.map((ref) => ($(ref).attr('href') ?? '').slice(1))
	);
	$('a.note-ref').each((_, ref) => {
		const marker = $(ref).find('sup.marker').attr('data-value') ?? '';
		$(ref).html(`<sup>${escapeXml(marker)}</sup>`);
	});
	const footnotes = Object.values(page.content.footnotes ?? {})
		.filter((note) => referenced.has(note.id))
		.map((note) => `<li id="${note.id}">${note.text}</li>`)
		.join('');
	const notesHtml = footnotes ? `<h2>Notes</h2><ol>${footnotes}</ol>` : '';
	return { title: page.meta.title, html: sanitize(serialize($) + notesHtml) };
}

function fetchStudyPage(uri: string) {
	return fetchJson<StudyPage>(
		`${origin}/study/api/v3/language-pages/type/content?lang=eng&uri=${encodeURIComponent(uri)}`
	);
}

/**
 * Flattens a table of contents into readable pages, skipping the "Contents" index pages.
 * Given a `region`, a magazine's "Regional Articles" keep only the sections whose title
 * contains it (e.g. "United States"), the way a printed edition carries one region's pages.
 */
export function tocPages(toc: Toc, region?: string) {
	const pages: { uri: string; title: string; section?: string }[] = [];
	const walk = (entries: TocEntry[], section?: string) => {
		for (const entry of entries) {
			const otherRegion =
				region &&
				/^Regional/i.test(section ?? '') &&
				!entry.section?.title?.toLowerCase().includes(region.toLowerCase());
			if (entry.section && otherRegion) continue;
			if (entry.section) walk(entry.section.entries ?? [], entry.section.title ?? section);
			else if (entry.content && entry.content.title !== 'Contents' && entry.content.uri !== toc.uri)
				pages.push({ ...entry.content, section });
		}
	};
	walk(toc.entries);
	return pages;
}

/** Fetches a whole Gospel Library publication (book, manual, scripture volume or magazine issue) as chapters. */
export async function fetchChurchBook(
	uri: string,
	region?: string
): Promise<{ title: string; chapters: Chapter[] }> {
	const toc = await fetchJson<Toc>(
		`${origin}/study/api/v3/language-pages/type/toc?lang=eng&uri=${encodeURIComponent(uri)}`
	);
	const chapters = await Promise.all(
		tocPages(toc, region).map(async (entry) => ({
			title: entry.title.replace(/\u00a0/g, ' '),
			section: entry.section,
			sourceUrl: `${origin}/study${entry.uri}?lang=eng`,
			html: renderStudyPage(await fetchStudyPage(entry.uri), []).html,
			notes: []
		}))
	);
	return { title: toc.title, chapters };
}

export const magazines = {
	liahona: 'Liahona',
	friend: 'Friend',
	ftsoy: 'For the Strength of Youth'
} as const;
export type Magazine = keyof typeof magazines;

function magazineSlug(magazine: Magazine) {
	return magazine === 'ftsoy' ? 'for-the-strength-of-youth' : magazine;
}

/** Finds the newest issue (e.g. `/liahona/2026/12`) listed on a magazine's landing page, refreshed daily. */
export async function latestIssueUri(magazine: Magazine) {
	const landing = await fetchText(`${origin}/study/magazines/${magazineSlug(magazine)}?lang=eng`, {
		maxAgeSeconds: 24 * 60 * 60
	});
	const issues = [
		...landing.matchAll(new RegExp(`/study(/${magazine}/\\d{4}/\\d{2})\\b`, 'g'))
	].map((match) => match[1]);
	if (!issues.length) throw new Error(`No issues found for ${magazine}`);
	return issues.sort().at(-1)!;
}

type MagazineCollection = { sections: { entries: { uri: string; src?: string }[] }[] };

/** The issue's printed cover, as listed on the magazine's collection page; null when it isn't listed. */
export async function issueCoverUrl(magazine: Magazine, uri: string) {
	const collection = await fetchJson<MagazineCollection>(
		`${origin}/study/api/v3/language-pages/type/collection?lang=eng&uri=${encodeURIComponent(`/magazines/${magazineSlug(magazine)}`)}`,
		{ maxAgeSeconds: 24 * 60 * 60 }
	);
	const src = collection.sections
		.flatMap((section) => section.entries)
		.find((entry) => entry.uri === uri)?.src;
	return src?.replace(/\/full\/[^/]+\/0\/default/, '/full/!1600,/0/default') ?? null;
}

export const churchLinks: LinkSource = {
	handles(url) {
		return url.hostname === 'www.churchofjesuschrist.org' && parseStudyUrl(url) !== null;
	},
	key(url) {
		const reference = parseStudyUrl(url)!;
		return `church:${reference.uri}:${reference.verses.join(',')}`;
	},
	async fetch(url) {
		const { uri, verses } = parseStudyUrl(url)!;
		const page = await fetchStudyPage(uri);
		return {
			...renderStudyPage(page, verses),
			sourceUrl: url.href,
			group: uri.startsWith('/scriptures/') ? 'Scriptures' : 'Church'
		};
	},
	popup: (url) => parseStudyUrl(url)!.uri.startsWith('/scriptures/')
};

/** Church links limited to scripture, for Church books whose other links (talks, manuals) would balloon the appendix. */
export const scriptureLinks: LinkSource = {
	...churchLinks,
	handles: (url) => churchLinks.handles(url) && churchLinks.popup!(url)
};
