import { describe, expect, it } from 'bun:test';
import { materializeLinks } from './links';
import type { Chapter, LinkSource } from './model';

const scripture: LinkSource = {
	handles: (url) => url.hostname === 'www.churchofjesuschrist.org',
	key: (url) => url.pathname,
	popup: () => true,
	fetch: (url) =>
		Promise.resolve({
			title: url.pathname === '/long' ? 'Long Chapter' : 'Book 3:2',
			html:
				url.pathname === '/long'
					? `<p>${'verse '.repeat(400)}</p>`
					: '<p id="p2"><span>2 </span>Second <a href="/study/x?lang=eng">verse</a>.<img src="x.png"/></p><p><span>3 </span>Third.</p>',
			sourceUrl: url.href,
			group: 'Scriptures'
		})
};

const fakeSource: LinkSource = {
	handles: (url) => url.hostname === 'www.fairlatterdaysaints.org',
	key: (url) => url.pathname,
	fetch(url) {
		if (url.pathname === '/broken') return Promise.reject(new Error('404'));
		return Promise.resolve({
			title: `Title of ${url.pathname}`,
			html: `<p>See <a href="/one">one</a> and <a href="https://elsewhere.org">elsewhere</a> and <a href="#n1">note</a>.</p>`,
			sourceUrl: url.href,
			group: 'FAIR'
		});
	}
};

const chapter: Chapter = {
	title: 'Part 1',
	sourceUrl: 'https://www.fairlatterdaysaints.org/blog/part-1',
	html: '<p><a href="https://fairmormon.org/one?fbclid=x">One</a>, <a href="https://www.fairlatterdaysaints.org/one#section">again</a>, <a href="https://elsewhere.org/x">elsewhere</a>, <a href="https://www.fairlatterdaysaints.org/broken">broken</a>.</p>',
	notes: [
		{
			url: 'https://www.fairlatterdaysaints.org/two',
			text: 'https://www.fairlatterdaysaints.org/two'
		},
		{ url: 'https://elsewhere.org/x', text: 'https://elsewhere.org/x' }
	]
};

const book = await materializeLinks([chapter], [fakeSource], 'full');

describe('materializeLinks', () => {
	it('fetches each linked page once, aliases and tracking params included', () => {
		expect(book.linked.map((article) => article.title)).toEqual(['Title of /one', 'Title of /two']);
	});

	it('points handled links into the book and numbers the rest as web links', () => {
		expect(book.chapters[0].html).toBe(
			'<p><a href="linked-0001.xhtml" id="linked-ref-1">One</a>, <a href="linked-0001.xhtml">again</a>, <a href="https://elsewhere.org/x">elsewhere</a><sup><a href="notes-001.xhtml#link-1" id="link-ref-1" epub:type="noteref">1</a></sup>, <a href="https://www.fairlatterdaysaints.org/broken">broken</a><sup><a href="notes-001.xhtml#link-2" id="link-ref-2" epub:type="noteref">2</a></sup>.</p>'
		);
		expect(book.chapters[0].webLinks?.[0]).toMatchObject({
			id: 'link-1',
			refId: 'link-ref-1',
			html: 'elsewhere.org: <a href="https://elsewhere.org/x"><span class="url">https://elsewhere.org/x</span></a>'
		});
	});

	it('links each pulled-in page back to where the main text first mentions it', () => {
		expect(book.linked[0].back).toEqual({
			href: 'chapter-001.xhtml#linked-ref-1',
			title: 'Part 1'
		});
	});

	it('links notes to their pulled-in page', () => {
		const [pulledIn, external] = book.chapters[0].notes;
		expect(pulledIn).toMatchObject({ bookHref: 'linked-0002.xhtml', bookTitle: 'Title of /two' });
		expect(external.bookHref).toBeUndefined();
	});

	it('rewrites links inside pulled-in pages without following them further', () => {
		expect(book.linked[1].html).toBe(
			'<p>See <a href="linked-0001.xhtml">one</a> and elsewhere and <a href="#n1">note</a>.</p>'
		);
	});
});

const scriptureBook = await materializeLinks(
	[
		{
			title: 'Part 2',
			sourceUrl: 'https://www.fairlatterdaysaints.org/blog/part-2',
			html: '<p><a href="https://www.churchofjesuschrist.org/short">v2</a> <a href="https://www.churchofjesuschrist.org/short">again</a> <a href="https://www.churchofjesuschrist.org/long">long</a></p>',
			notes: []
		}
	],
	[scripture],
	'full'
);

describe('materializeLinks with scripture', () => {
	it('turns short passages into one pop-up footnote linked from every mention', () => {
		expect(scriptureBook.chapters[0].html).toBe(
			'<p><a href="notes-001.xhtml#fn-1" id="ref-1" epub:type="noteref">v2</a> <a href="notes-001.xhtml#fn-1" epub:type="noteref">again</a> <a href="linked-0002.xhtml" id="linked-ref-1">long</a></p>'
		);
		expect(scriptureBook.chapters[0].popups).toEqual([
			{
				id: 'fn-1',
				refId: 'ref-1',
				title: 'Book 3:2',
				html: '<span>2 </span>Second verse. <span>3 </span>Third.'
			}
		]);
	});
});

describe('materializeLinks within one book', () => {
	it('points links to another chapter of the same book at that chapter instead of fetching it', async () => {
		const book = await materializeLinks(
			[
				{
					title: 'One',
					sourceUrl: 'https://www.fairlatterdaysaints.org/one',
					html: '<p><a href="/two">next</a></p>',
					notes: []
				},
				{
					title: 'Two',
					sourceUrl: 'https://www.fairlatterdaysaints.org/two',
					html: '<p>Two.</p>',
					notes: []
				}
			],
			[fakeSource],
			'full'
		);
		expect(book.chapters[0].html).toBe('<p><a href="chapter-002.xhtml">next</a></p>');
		expect(book.linked).toEqual([]);
	});
});

describe('materializeLinks modes', () => {
	const chapters: Chapter[] = [
		{
			title: 'Modes',
			sourceUrl: 'https://www.fairlatterdaysaints.org/blog/modes',
			html: '<p><a href="https://www.churchofjesuschrist.org/short">v2</a> <a href="/long-read">read</a></p>',
			notes: []
		}
	];
	const longRead: LinkSource = {
		...fakeSource,
		fetch: (url) =>
			Promise.resolve({
				title: 'Long read',
				html: `<p>${'opening '.repeat(200)}</p><p>${'middle '.repeat(400)}</p><p>end</p>`,
				sourceUrl: url.href,
				group: 'FAIR'
			})
	};

	it('none keeps pages as web links but still pops up scripture', async () => {
		const book = await materializeLinks(chapters, [scripture, longRead], 'none');
		expect(book.linked).toEqual([]);
		expect(book.chapters[0].popups).toHaveLength(1);
		expect(book.chapters[0].html).toContain(
			'<a href="https://www.fairlatterdaysaints.org/long-read">read</a><sup>'
		);
	});

	it('excerpts keeps only the opening of a long page', async () => {
		const [article] = (
			await materializeLinks(chapters, [scripture, longRead], 'excerpts')
		).linked.filter((entry) => entry.title === 'Long read');
		expect(article.html).toContain('opening');
		expect(article.html).not.toContain('end');
		expect(article.html).toContain('Excerpt.');
	});
});

describe('materializeLinks with image links', () => {
	it('shows a linked image once, after its paragraph', async () => {
		const { chapters } = await materializeLinks(
			[
				{
					title: 'Images',
					sourceUrl: 'https://www.fairlatterdaysaints.org/blog/images',
					html: '<p>See <a href="/a.png">this</a> and <a href="/a.png">again</a>.</p><p><a href="/answers/File:B.jpg">B</a></p><p><a href="https://www.dropbox.com/s/x/C.jpg?dl=0">C</a></p>',
					notes: []
				}
			],
			[],
			'none'
		);
		expect(chapters[0].html.match(/<img [^>]*>/g)).toEqual([
			'<img src="https://www.fairlatterdaysaints.org/a.png" alt=""/>',
			'<img src="https://www.fairlatterdaysaints.org/answers/Special:FilePath/B.jpg" alt=""/>',
			'<img src="https://www.dropbox.com/s/x/C.jpg?raw=1" alt=""/>'
		]);
		expect(chapters[0].html).toContain('</sup>.</p><p><img');
	});
});
