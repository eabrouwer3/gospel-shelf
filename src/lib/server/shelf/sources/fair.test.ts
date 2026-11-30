import { describe, expect, it } from 'bun:test';
import { cleanAnswersPage, cleanSeriesPost, parseSeriesIndex } from './fair';

const post = `
<h2>Part 7: Example Questions [Section B]</h2>
<h4>By Jane Writer</h4>
<p>&nbsp;</p>
<p>Opening paragraph with <a href="https://example.org/a">a link</a>.</p>
<p>Closing paragraph.</p>
<p>***</p>
<p>Sources used in this entry:</p>
<p><a href="https://example.org/a">https://example.org/a</a></p>
<p>&nbsp;</p>
<p><a href="https://example.org/b">https://example.org/b</a><br><a href="https://example.org/c">https://example.org/c</a></p>
<p><a href="https://example.org/photo.png"><img src="https://example.org/photo-150.png"></a>Jane Writer is a volunteer.</p>
`;

describe('cleanSeriesPost', () => {
	const cleaned = cleanSeriesPost(post);

	it('drops the repeated part heading and byline', () => {
		expect(cleaned.html).not.toContain('Part 7');
		expect(cleaned.html).not.toContain('Jane Writer');
		expect(cleaned.html.startsWith('<p>Opening paragraph')).toBe(true);
	});

	it('moves the sources list into notes and stops before the author bio', () => {
		expect(cleaned.notes.map((note) => note.url)).toEqual([
			'https://example.org/a',
			'https://example.org/b',
			'https://example.org/c'
		]);
		expect(cleaned.html).not.toContain('Sources used');
		expect(cleaned.html).not.toContain('***');
		expect(cleaned.html).not.toContain('<img');
	});

	it('does not nest the chapter inside an empty heading left before the byline', () => {
		const { html } = cleanSeriesPost(
			'<h1>Part 2: X</h1><h3></h3><h3>by Jane Writer</h3><p>First.</p><p>Second.</p>'
		);
		expect(html).toBe('<p>First.</p><p>Second.</p>');
	});

	it('keeps the body untouched when there is no sources list', () => {
		expect(cleanSeriesPost('<p>Just text.</p>')).toEqual({ html: '<p>Just text.</p>', notes: [] });
	});
});

describe('parseSeriesIndex', () => {
	it('keeps only series links, strips the series prefix and tracking query', () => {
		const index = `
			<a href="https://site.org/blog/2026/01/12/in-memoriam">In memoriam</a>
			<a href="https://site.org/blog/2021/08/26/part-2?fbclid=abc">Series Name, Part 2: Second &amp; More</a>
			<a href="https://site.org/blog/2021/08/27/part-3">Series Name, Part 3: Third</a>`;
		expect(parseSeriesIndex(index, 'Series Name')).toEqual([
			{ url: 'https://site.org/blog/2021/08/26/part-2', title: 'Part 2: Second & More' },
			{ url: 'https://site.org/blog/2021/08/27/part-3', title: 'Part 3: Third' }
		]);
	});
});

describe('cleanAnswersPage', () => {
	it('keeps the article when an unclosed navigation box wraps the whole page', () => {
		const page = `<div class="mw-parser-output"><div class="mw-collapsible"><div class="mw-collapsible-content">
			<table class="table"><tr><td><a href="/answers/Main_Page">Back to index</a></td></tr></table>
			<div id="toc" class="toc">Contents</div>
			<h2>Question</h2><p>Answer text.</p>
			<div class="mw-collapsible"><div class="mw-collapsible-content"><table class="wikitable"><tr><td>Learn more</td></tr></table></div></div>`;
		const cleaned = cleanAnswersPage(page);
		expect(cleaned).toContain('<h2>Question</h2><p>Answer text.</p>');
		expect(cleaned).not.toMatch(/Back to index|Contents|Learn more/);
	});
});
