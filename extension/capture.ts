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
