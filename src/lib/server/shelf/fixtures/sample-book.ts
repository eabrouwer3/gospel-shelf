import type { Book } from '../model';

/** A small synthetic book (no copyrighted text) for tests and the CI epubcheck run. */
export const sampleBook: Book = {
	id: 'test-book',
	title: 'A Test Book',
	author: 'Test Author',
	publisher: 'Test Publisher',
	description: 'For tests.',
	chapters: [
		{
			title: 'Part 1: Start',
			sourceUrl: 'https://example.org/1',
			html: '<p>Body with <a href="linked-0001.xhtml">a linked page</a> and a verse<a id="ref-1" epub:type="noteref" href="notes-001.xhtml#fn-1">*</a>.</p>',
			popups: [{ id: 'fn-1', refId: 'ref-1', title: 'Book 3:2', html: '<p>Second verse.</p>' }],
			notes: [
				{
					url: 'https://example.org/a',
					text: 'https://example.org/a',
					bookHref: 'linked-0001.xhtml',
					bookTitle: 'Linked'
				},
				{ url: 'https://example.org/b', text: 'https://example.org/b' }
			]
		},
		{
			title: 'Part 2: No Sources',
			sourceUrl: 'https://example.org/2',
			html: '<p>Body.</p>',
			notes: []
		}
	],
	linked: [
		{
			title: 'Linked',
			html: '<p>Linked body.</p>',
			sourceUrl: 'https://example.org/a',
			group: 'FAIR'
		}
	]
};
