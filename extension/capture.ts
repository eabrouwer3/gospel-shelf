import { Readability } from '@mozilla/readability';

/** Runs in the page: extracts the article as the reader sees it, logged-in and script-rendered content included. */
globalThis.shelfCapture = () => {
	const article = new Readability(document.cloneNode(true) as Document).parse();
	if (!article?.content) return null;
	return {
		url: location.href,
		title: article.title ?? document.title,
		byline: article.byline ?? undefined,
		siteName: article.siteName ?? undefined,
		html: article.content
	};
};

/** Runs in the page: the title, links and advertised feeds, so the server can offer series and subscriptions. */
globalThis.shelfInspect = () => ({
	url: location.href,
	title: document.title,
	links: [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
		.map((link) => ({ url: link.href, text: link.innerText.replace(/\s+/g, ' ').trim() }))
		.filter((link) => link.text && /^https?:/.test(link.url))
		.slice(0, 2000),
	feeds: [
		...document.querySelectorAll<HTMLLinkElement>(
			'link[rel~="alternate"][type="application/rss+xml"], link[rel~="alternate"][type="application/atom+xml"]'
		)
	].map((link) => ({ url: link.href, title: link.title || document.title }))
});
