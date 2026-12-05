import { describe, expect, it } from 'bun:test';
import { extractArticle } from './extract';

const paragraph = (topic: string) =>
	`<p>A made-up paragraph about ${topic}, long enough, with commas, clauses and plenty of words, that a reader view scores it as the body of the page rather than as navigation or chrome.</p>`;

describe('extractArticle', () => {
	it('reads the article and resolves relative links against the page URL', () => {
		const article = extractArticle(
			`<html><head><title>Field Notes</title></head><body>
			<nav><a href="/">Home</a></nav>
			<article><h1>Field Notes</h1>${paragraph('birds')}${paragraph('rivers')}
			<p>See <a href="/part-2">the next part</a>, with more words, commas, and a sentence that keeps going on.</p></article>
			<footer>Footer</footer></body></html>`,
			'https://example.org/notes/part-1'
		);
		expect(article?.title).toBe('Field Notes');
		expect(article?.html).toContain('birds');
		expect(article?.html).toContain('href="https://example.org/part-2"');
		expect(article?.html).not.toContain('Footer');
	});
});
