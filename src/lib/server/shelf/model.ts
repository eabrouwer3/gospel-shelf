export type Note = {
	url: string;
	text: string;
	/** Where the note points inside the book, when the linked page was pulled in. */
	bookHref?: string;
	bookTitle?: string;
};

/** A short linked passage shown as a pop-up footnote instead of a jump to the appendix. */
export type Popup = {
	id: string;
	/** The id of the first link to it in the chapter, for the "back" link. */
	refId: string;
	title: string;
	html: string;
};

export type Chapter = {
	title: string;
	/** Sanitized XHTML body fragment, without the chapter heading. */
	html: string;
	sourceUrl: string;
	notes: Note[];
	popups?: Popup[];
	/** Web links the book doesn't include, numbered so readers without a browser can see the address. */
	webLinks?: Popup[];
	/** Groups chapters in the table of contents, e.g. "1 Nephi". */
	section?: string;
};

export type LinkedArticle = {
	title: string;
	html: string;
	sourceUrl: string;
	/** Groups the article in the appendix, e.g. "Scriptures" or "FAIR". */
	group: string;
	/** Where the main text first links to it, for the "back" link. */
	back?: { href: string; title: string };
};

export type LinkSource = {
	handles(url: URL): boolean;
	/** Identity used to fetch each page once, e.g. a scripture chapter plus verse range. */
	key(url: URL): string;
	fetch(url: URL): Promise<LinkedArticle>;
	/** Whether the link is a short passage (a scripture verse) worth a pop-up footnote. */
	popup?(url: URL): boolean;
};

export function chapterFile(index: number) {
	return `chapter-${String(index + 1).padStart(3, '0')}.xhtml`;
}

export function notesFile(index: number) {
	return `notes-${String(index + 1).padStart(3, '0')}.xhtml`;
}

export function linkedArticleFile(index: number) {
	return `linked-${String(index + 1).padStart(4, '0')}.xhtml`;
}

export type Book = {
	id: string;
	title: string;
	author: string;
	publisher: string;
	description: string;
	chapters: Chapter[];
	linked: LinkedArticle[];
	/** The publisher's own cover image; a plain title cover is drawn when absent. */
	coverUrl?: string;
};
