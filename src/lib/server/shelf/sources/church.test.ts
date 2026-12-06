import { describe, expect, it } from 'bun:test';
import { parseStudyUrl, renderStudyPage, tocPages } from './church';

describe('parseStudyUrl', () => {
	it.each([
		[
			'https://www.churchofjesuschrist.org/study/scriptures/bofm/alma/18.24-28?lang=eng#p24',
			'/scriptures/bofm/alma/18',
			[24, 25, 26, 27, 28]
		],
		[
			'https://www.churchofjesuschrist.org/study/scriptures/nt/matt/13.1–3?lang=eng',
			'/scriptures/nt/matt/13',
			[1, 2, 3]
		],
		[
			'https://www.churchofjesuschrist.org/study/scriptures/bofm/jacob/2?lang=eng&id=p27%2Cp30#p27',
			'/scriptures/bofm/jacob/2',
			[27, 30]
		],
		[
			'https://www.churchofjesuschrist.org/study/manual/gospel-topics-essays/an-essay?lang=eng',
			'/manual/gospel-topics-essays/an-essay',
			[]
		]
	])('%s', (href, uri, verses) => {
		expect(parseStudyUrl(new URL(href))).toEqual({ uri, verses });
	});

	it('ignores non-study pages', () => {
		expect(parseStudyUrl(new URL('https://www.churchofjesuschrist.org/callings/music'))).toBeNull();
	});
});

const chapterPage = {
	meta: { title: 'Book 3' },
	content: {
		body: `<header><h1>Book 3</h1></header>
<p class="verse" id="p1"><span class="verse-number">1 </span>First verse.</p>
<p class="verse" id="p2"><span class="verse-number">2 </span>Second <a class="study-note-ref" href="#note2_a"><sup class="marker" data-value="a"></sup>verse</a>.</p>
<p class="verse" id="p3"><span class="verse-number">3 </span>Third verse.</p>`
	}
};

describe('renderStudyPage', () => {
	it('keeps only the cited verses and drops study-note markers', () => {
		const rendered = renderStudyPage(chapterPage, [2, 3]);
		expect(rendered.title).toBe('Book 3:2–3');
		expect(rendered.html).toBe(
			'<p id="p2"><span>2 </span>Second verse.</p><p id="p3"><span>3 </span>Third verse.</p>'
		);
	});

	it('numbers footnote markers and appends the footnotes for articles', () => {
		const rendered = renderStudyPage(
			{
				meta: { title: 'An Essay' },
				content: {
					body: '<p id="p1">Claim.<a class="note-ref" href="#note1"><sup class="marker" data-value="1"></sup></a></p>',
					footnotes: { note1: { id: 'note1', marker: '1.', text: '<p>A source.</p>' } }
				}
			},
			[]
		);
		expect(rendered.html).toContain('<a href="#note1"><sup>1</sup></a>');
		expect(rendered.html).toContain('<li id="note1"><p>A source.</p></li>');
	});

	it('renders a whole chapter with its summary but without study notes', () => {
		const rendered = renderStudyPage(
			{
				meta: { title: '1 Nephi 8' },
				content: {
					body: `<header><p class="title-number">Chapter 8</p><p class="study-summary">Lehi sees a vision.</p></header>
<p class="verse" id="p1"><span>1 </span>We gathered <a class="study-note-ref" href="#note1_a"><sup class="marker" data-value="a"></sup>seeds</a>.</p>`,
					footnotes: { note1_a: { id: 'note1_a', marker: '1a', text: '<p>Cross reference.</p>' } }
				}
			},
			[]
		);
		expect(rendered.html).toBe(
			'<p><em>Lehi sees a vision.</em></p>\n<p id="p1"><span>1 </span>We gathered seeds.</p>'
		);
	});

	it('keeps article bylines and asks for e-reader sized images', () => {
		const rendered = renderStudyPage(
			{
				meta: { title: 'Article' },
				content: {
					body: `<header><h1>Article</h1><div class="byline"><p class="author-name">By Someone</p></div></header>
<p><img src="https://www.churchofjesuschrist.org/imgs/abc/full/%21200%2C/0/default" alt="x"/></p>`
				}
			},
			[]
		);
		expect(rendered.html).not.toContain('<h1>');
		expect(rendered.html).toContain('<p>By Someone</p>');
		expect(rendered.html).toContain('/imgs/abc/full/!1000,/0/default');
	});
});

describe('tocPages', () => {
	it('flattens nested sections and skips index pages', () => {
		expect(
			tocPages({
				title: 'The Book of Mormon',
				uri: '/scriptures/bofm',
				entries: [
					{ content: { uri: '/scriptures/bofm', title: 'Contents' } },
					{ content: { uri: '/scriptures/bofm/introduction', title: 'Introduction' } },
					{
						section: {
							title: '1 Nephi',
							entries: [
								{ content: { uri: '/scriptures/bofm/1-ne', title: 'Contents' } },
								{ content: { uri: '/scriptures/bofm/1-ne/1', title: '1 Nephi 1' } }
							]
						}
					}
				]
			})
		).toEqual([
			{ uri: '/scriptures/bofm/introduction', title: 'Introduction', section: undefined },
			{ uri: '/scriptures/bofm/1-ne/1', title: '1 Nephi 1', section: '1 Nephi' }
		]);
	});

	it('keeps only the chosen region of a magazine’s regional pages', () => {
		const regional = (title: string, uri: string) => ({
			section: { title, entries: [{ content: { uri, title: `${title} article` } }] }
		});
		const pages = tocPages(
			{
				title: 'Liahona December 2026',
				uri: '/liahona/2026/12',
				entries: [
					{ content: { uri: '/liahona/2026/12/01', title: 'Christmas Message' } },
					{
						section: {
							title: 'Regional Articles',
							entries: [
								regional('Australia Local Pages', '/au'),
								regional('United States and Canada Section', '/us')
							]
						}
					}
				]
			},
			'united states'
		);
		expect(pages.map((page) => page.uri)).toEqual(['/liahona/2026/12/01', '/us']);
	});
});
