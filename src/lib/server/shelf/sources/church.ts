import { fetchJson } from '../http';
import type { LinkSource } from '../model';
import { escapeXml, loadFragment, sanitize, serialize } from '../xhtml';

type StudyFootnote = { id: string; marker: string; text: string };
type StudyPage = {
	meta: { title: string };
	content: { body: string; footnotes?: Record<string, StudyFootnote> };
};

export type StudyReference = { uri: string; verses: number[] };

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

/** Turns a study page into book XHTML: just the cited verses for scripture, or the page with its footnotes. */
export function renderStudyPage(page: StudyPage, verses: number[]) {
	const $ = loadFragment(page.content.body);
	$('header, p.reference, p.short-reference, p.title-number').remove();
	if (verses.length) {
		const wanted = new Set(verses.map((verse) => `p${verse}`));
		$('a.study-note-ref').each((_, ref) => {
			$(ref).replaceWith($(ref).text());
		});
		const html = $('p.verse')
			.filter((_, verse) => wanted.has($(verse).attr('id') ?? ''))
			.toArray()
			.map((verse) => serialize($, verse))
			.join('');
		return { title: `${page.meta.title}:${formatVerses(verses)}`, html: sanitize(html) };
	}

	$('a.note-ref, a.study-note-ref').each((_, ref) => {
		const marker = $(ref).find('sup.marker').attr('data-value') ?? '';
		$(ref).html(`<sup>${escapeXml(marker)}</sup>`);
	});
	const footnotes = Object.values(page.content.footnotes ?? {})
		.map((note) => `<li id="${note.id}">${note.text}</li>`)
		.join('');
	const notesHtml = footnotes ? `<h2>Notes</h2><ol>${footnotes}</ol>` : '';
	return { title: page.meta.title, html: sanitize(serialize($) + notesHtml) };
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
		const page = await fetchJson<StudyPage>(
			`https://www.churchofjesuschrist.org/study/api/v3/language-pages/type/content?lang=eng&uri=${encodeURIComponent(uri)}`
		);
		return {
			...renderStudyPage(page, verses),
			sourceUrl: url.href,
			group: uri.startsWith('/scriptures/') ? 'Scriptures' : 'Church'
		};
	}
};
