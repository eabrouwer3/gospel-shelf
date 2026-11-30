import { buildEpub } from './epub';
import { fetchBytes, fetchText } from './http';
import { materializeLinks } from './links';
import type { Book } from './model';
import {
	churchLinks,
	fetchChurchBook,
	latestIssueUri,
	magazines,
	scriptureLinks,
	type Magazine
} from './sources/church';
import { cleanSeriesPost, fairLinks, fetchBlogPost, fetchSeriesIndex } from './sources/fair';
import { interpreterLinks } from './sources/interpreter';

/** `open` collections may be shown to anyone; the rest only to allowlisted users until the publisher grants permission. */
export type Permission = 'open' | 'pending' | 'private';

export type CollectionParam = { name: string; description: string; required: boolean };

export type BuiltBook = { title: string; fileName: string; epub: Uint8Array; summary: string };

export type Collection = {
	id: string;
	title: string;
	permission: Permission;
	params: CollectionParam[];
	build(params: Record<string, string | undefined>): Promise<BuiltBook>;
};

const linkSources = [fairLinks, churchLinks, interpreterLinks];
const churchPublisher = 'The Church of Jesus Christ of Latter-day Saints (churchofjesuschrist.org)';

function slugify(text: string) {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

async function packBook(book: Book): Promise<BuiltBook> {
	const epub = await buildEpub(book);
	return {
		title: book.title,
		fileName: `${book.id}.epub`,
		epub,
		summary: `${book.chapters.length} chapters, ${book.linked.length} linked articles, ${(epub.byteLength / 1024 / 1024).toFixed(1)} MB`
	};
}

function requireParam(params: Record<string, string | undefined>, name: string) {
	const value = params[name];
	if (!value) throw new Error(`Missing --${name}`);
	return value;
}

async function churchCollectionBook(uri: string, overrides: Partial<Book> = {}) {
	const { title, chapters } = await fetchChurchBook(uri);
	return packBook({
		id: slugify(uri),
		title,
		author: 'The Church of Jesus Christ of Latter-day Saints',
		publisher: churchPublisher,
		description: `From the Gospel Library at churchofjesuschrist.org/study${uri}. © Intellectual Reserve, Inc. Personal, non-commercial use.`,
		...(await materializeLinks(chapters, [scriptureLinks])),
		...overrides
	});
}

const magazineCollections: Collection[] = (Object.keys(magazines) as Magazine[]).map(
	(magazine) => ({
		id: magazine,
		title: magazines[magazine],
		permission: 'pending',
		params: [
			{ name: 'issue', description: 'Issue as YYYY/MM; defaults to the newest', required: false }
		],
		async build(params) {
			const uri = params.issue ? `/${magazine}/${params.issue}` : await latestIssueUri(magazine);
			const [, year, month] = uri.split('/').slice(1);
			const issueName = new Date(Number(year), Number(month) - 1).toLocaleString('en-US', {
				month: 'long',
				year: 'numeric'
			});
			return churchCollectionBook(uri, { title: `${magazines[magazine]}, ${issueName}` });
		}
	})
);

export const collections: Collection[] = [
	{
		id: 'fair-ces-rebuttal',
		title: 'The CES Letter Rebuttal',
		permission: 'pending',
		params: [],
		async build() {
			const entries = await fetchSeriesIndex(
				'https://www.fairlatterdaysaints.org/answers/Sarah_Allen_CES_Response_Posts',
				'The CES Letter Rebuttal'
			);
			const chapters = await Promise.all(
				entries.map(async (entry) => {
					const post = await fetchBlogPost(entry.url);
					return {
						title: entry.title,
						sourceUrl: entry.url,
						...cleanSeriesPost(post.content.rendered)
					};
				})
			);
			return packBook({
				id: 'fair-ces-rebuttal',
				title: 'The CES Letter Rebuttal',
				author: 'Sarah Allen',
				publisher: 'FAIR (fairlatterdaysaints.org)',
				description:
					'A 69-part response to the CES Letter, originally published on the FAIR blog, 2021–2022.',
				...(await materializeLinks(chapters, linkSources))
			});
		}
	},
	{
		id: 'gospel-library',
		title: 'Any Gospel Library book or manual',
		permission: 'pending',
		params: [
			{
				name: 'uri',
				description:
					'Path after churchofjesuschrist.org/study, e.g. /manual/teaching-in-the-saviors-way-2022',
				required: true
			}
		],
		build: (params) => churchCollectionBook(requireParam(params, 'uri'))
	},
	{
		id: 'book-of-mormon-topic',
		title: 'Book of Mormon study copy for a topic',
		permission: 'pending',
		params: [
			{ name: 'topic', description: 'Study topic, e.g. "Faith in Jesus Christ"', required: true }
		],
		async build(params) {
			const topic = requireParam(params, 'topic');
			return churchCollectionBook('/scriptures/bofm', {
				id: `book-of-mormon-study-${slugify(topic)}`,
				title: `Book of Mormon — Study: ${topic}`,
				description: `A fresh copy of the Book of Mormon for studying “${topic}”. Highlight everything you find about it. From churchofjesuschrist.org. © Intellectual Reserve, Inc. Personal, non-commercial use.`
			});
		}
	},
	...magazineCollections,
	{
		id: 'interpreter-volume',
		title: 'Interpreter: A Journal of Latter-day Saint Faith and Scholarship',
		permission: 'open',
		params: [
			{ name: 'volume', description: 'Volume number; defaults to the newest', required: false }
		],
		async build(params) {
			const volume = params.volume ?? (await latestInterpreterVolume());
			return {
				title: `Interpreter, Volume ${volume}`,
				fileName: `interpreter-volume-${volume}.epub`,
				epub: await fetchBytes(
					`https://cdn.interpreterfoundation.org/jnlepub/Interpreter-Volume-${volume}-EPUB.epub`
				),
				summary: 'official Interpreter Foundation EPUB, unchanged (CC BY-NC-ND 4.0)'
			};
		}
	}
];

/** Volumes are listed before their EPUB exists, so this returns the newest volume page with a published EPUB link. */
async function latestInterpreterVolume() {
	const journal = await fetchText('https://interpreterfoundation.org/journal', {
		maxAgeSeconds: 24 * 60 * 60
	});
	const volumes = new Map(
		[...journal.matchAll(/\/journal\/volume\/(volume-(\d+)-\d{4})/g)].map((match) => [
			Number(match[2]),
			match[1]
		])
	);
	for (const volume of [...volumes.keys()].sort((a, b) => b - a)) {
		const page = await fetchText(
			`https://interpreterfoundation.org/journal/volume/${volumes.get(volume)}`,
			{ maxAgeSeconds: 24 * 60 * 60 }
		).catch(() => '');
		if (page.includes(`Interpreter-Volume-${volume}-EPUB.epub`)) return String(volume);
	}
	throw new Error('No Interpreter volume with a published EPUB found');
}

export function findCollection(id: string) {
	return collections.find((collection) => collection.id === id);
}
