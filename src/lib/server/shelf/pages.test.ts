import { describe, expect, it } from 'bun:test';
import type { LinkSource } from './model';
import { pageChapter, parseCapturedPages } from './pages';

const fair: LinkSource = {
	handles: (url) => url.hostname === 'www.fairlatterdaysaints.org',
	key: (url) => url.pathname,
	fetch: (url) =>
		Promise.resolve({
			title: 'From the API',
			html: '<p>Clean text.</p>',
			sourceUrl: url.href,
			group: 'FAIR'
		})
};

describe('parseCapturedPages', () => {
	it('keeps the string fields of each page', () => {
		const pages = parseCapturedPages(
			JSON.stringify([{ url: 'https://example.org/a', title: 'A', html: '<p>x</p>', extra: 1 }])
		);
		expect(pages).toEqual([
			{
				url: 'https://example.org/a',
				title: 'A',
				byline: undefined,
				siteName: undefined,
				html: '<p>x</p>'
			}
		]);
	});

	it('rejects empty lists and pages without a web URL', () => {
		expect(() => parseCapturedPages('[]')).toThrow();
		expect(() => parseCapturedPages(JSON.stringify([{ url: 'javascript:alert(1)' }]))).toThrow();
	});
});

describe('pageChapter', () => {
	it('prefers a site adapter over the captured copy', async () => {
		const chapter = await pageChapter(
			{ url: 'https://fairlatterdaysaints.org/blog/2024/01/01/post', html: '<p>Captured.</p>' },
			[fair]
		);
		expect(chapter.title).toBe('From the API');
		expect(chapter.html).toBe('<p>Clean text.</p>');
	});

	it('uses the captured article, with its byline and without a repeated title', async () => {
		const chapter = await pageChapter(
			{
				url: 'https://example.org/post',
				title: 'A  Post',
				byline: 'By Someone & Co',
				html: '<div><h1>A Post</h1><p>Body.</p><script>x()</script></div>'
			},
			[fair]
		);
		expect(chapter.title).toBe('A  Post');
		expect(chapter.html).toBe('<p><em>By Someone &amp; Co</em></p><div><p>Body.</p></div>');
		expect(chapter.sourceUrl).toBe('https://example.org/post');
	});

	it('drops the site name from the title and a byline the article already shows', async () => {
		const chapter = await pageChapter(
			{
				url: 'https://example.org/post',
				title: 'On Mornings | Test Blog',
				siteName: 'Test Blog',
				byline: 'By A. Writer',
				html: '<p>By A. Writer</p><p>Body.</p>'
			},
			[]
		);
		expect(chapter.title).toBe('On Mornings');
		expect(chapter.html).toBe('<p>By A. Writer</p><p>Body.</p>');
	});

	it('explains that unknown sites need the extension', async () => {
		const error = await pageChapter({ url: 'https://example.org/post' }, [fair]).catch(
			(error: Error) => error
		);
		expect((error as Error).message).toMatch(/extension/);
	});
});
