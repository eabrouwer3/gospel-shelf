import { describe, expect, it } from 'bun:test';
import { loadFragment, sanitize } from './xhtml';

describe('sanitize', () => {
	it('removes empty elements so the output re-parses to the same tree', () => {
		const html = sanitize('<h3></h3><h3>by Someone</h3><p>Body.</p>');
		expect(html).toBe('<h3>by Someone</h3><p>Body.</p>');
		expect(loadFragment(html).xml()).toBe(html);
	});

	it('drops scripts, styles, classes and unknown wrappers but keeps their text', () => {
		expect(
			sanitize(
				'<script>x()</script><section class="c"><p style="color:red">Kept <font>text</font></p></section>'
			)
		).toBe('<p>Kept text</p>');
	});

	it('never leaves block elements inside inline, paragraph or heading elements', () => {
		expect(
			sanitize(
				'<span><p>One</p></span><p>Two<blockquote>Quote</blockquote></p><h2>See:<div>Three</div></h2>'
			)
		).toBe('<p>One</p><p>Two</p><blockquote>Quote</blockquote><div>See:<div>Three</div></div>');
	});

	it('turns old-style named anchors into ids that same-page links can reach', () => {
		expect(
			sanitize(
				'<p>Claim.<a href="#_ftn1">[1]</a></p><p><a name="_ftn1" href="#_ftnref1">[1]</a> Source.</p>'
			)
		).toBe('<p>Claim.<a href="#_ftn1">[1]</a></p><p><a id="_ftn1">[1]</a> Source.</p>');
	});

	it('makes ids valid and unique, and unlinks references to missing ids', () => {
		const html = sanitize(
			'<p id="cite:1">A</p><p id="cite:1">B</p><p><a href="#cite:1">ok</a> <a href="#gone">gone</a></p>'
		);
		expect(html).toBe('<p id="cite_1">A</p><p>B</p><p><a href="#cite_1">ok</a> gone</p>');
	});

	it('wraps a list nested directly in another list in a list item', () => {
		expect(sanitize('<ol><li>A</li><ol><li>B</li></ol></ol>')).toBe(
			'<ol><li>A</li><li><ol><li>B</li></ol></li></ol>'
		);
	});

	it('moves a figure caption after the rest of the figure', () => {
		expect(
			sanitize(
				'<figure><img src="a.jpg"/><figcaption>Caption</figcaption><img src="b.jpg"/></figure>'
			)
		).toBe('<figure><img src="a.jpg"/><img src="b.jpg"/><figcaption>Caption</figcaption></figure>');
	});

	it('flattens definition lists that MediaWiki uses only for indentation', () => {
		expect(sanitize('<dl><dd>Indented</dd></dl>')).toBe('<div><div>Indented</div></div>');
	});
});
