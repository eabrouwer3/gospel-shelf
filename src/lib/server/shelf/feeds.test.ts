import { describe, expect, it } from 'bun:test';
import { advertisedFeeds, parseFeed } from './feeds';

describe('parseFeed', () => {
	it('reads RSS items, keeping only full-text content', () => {
		const feed = parseFeed(
			`<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
			<title>Test Blog</title>
			<item><title>Second</title><link>/posts/2</link><guid>post-2</guid>
				<description>Short summary</description>
				<content:encoded><![CDATA[<p>Full text.</p>]]></content:encoded></item>
			<item><title>First</title><link>https://blog.example.org/posts/1</link><description>Summary only</description></item>
			</channel></rss>`,
			'https://blog.example.org/feed'
		);
		expect(feed).toEqual({
			title: 'Test Blog',
			items: [
				{
					id: 'post-2',
					url: 'https://blog.example.org/posts/2',
					title: 'Second',
					html: '<p>Full text.</p>'
				},
				{
					id: 'https://blog.example.org/posts/1',
					url: 'https://blog.example.org/posts/1',
					title: 'First',
					html: undefined
				}
			]
		});
	});

	it('reads Atom entries', () => {
		const feed = parseFeed(
			`<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Blog</title>
			<entry><title>One</title><id>tag:one</id><link rel="alternate" href="https://a.example/1"/><summary>s</summary></entry>
			</feed>`,
			'https://a.example/atom.xml'
		);
		expect(feed?.title).toBe('Atom Blog');
		expect(feed?.items).toEqual([
			{ id: 'tag:one', url: 'https://a.example/1', title: 'One', html: undefined }
		]);
	});

	it('rejects HTML pages', () => {
		expect(parseFeed('<html><body><p>Hi</p></body></html>', 'https://a.example/')).toBeNull();
	});
});

describe('advertisedFeeds', () => {
	it('finds RSS and Atom alternate links', () => {
		expect(
			advertisedFeeds(
				'<head><link rel="alternate" type="application/rss+xml" title="Posts" href="/feed"/><link rel="stylesheet" href="/s.css"/></head>',
				'https://a.example/post'
			)
		).toEqual([{ url: 'https://a.example/feed', title: 'Posts' }]);
	});
});
