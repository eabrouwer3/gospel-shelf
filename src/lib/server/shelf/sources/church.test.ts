import { describe, expect, it } from 'bun:test';
import { parseStudyUrl, renderStudyPage } from './church';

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
});
