/** Types shared by the `/api` routes and the browser extension. */

/** An article as the extension captured it from the open tab, with Readability. */
export type CapturedPage = {
	url: string;
	title?: string;
	byline?: string;
	siteName?: string;
	/** Readability's article HTML; absent when the page couldn't be read, so the server must fetch it. */
	html?: string;
};

export type PageLink = { url: string; text: string };

/** What the extension knows about the open tab when it asks for options. */
export type PageInfo = { url: string; title?: string; links?: PageLink[]; feeds?: Feed[] };

/** An RSS or Atom feed a page advertises with `<link rel="alternate">`. */
export type Feed = { url: string; title: string };

/** Something the server can build from a page, e.g. "This page" or "Whole issue: Liahona, November 2026". */
export type PageOption = {
	collectionId: string;
	label: string;
	params: Record<string, string>;
	/** The extension should attach the captured page as the `pages` param. */
	wantsCapture: boolean;
};

/**
 * How a book handles the pages it links to, sent as the `linked` param: `none` keeps
 * them as web links, `excerpts` adds the opening of each, `full` adds each whole.
 */
export const linkedModes = ['none', 'excerpts', 'full'] as const;
export type LinkedMode = (typeof linkedModes)[number];

export type DeliveryStatus = 'queued' | 'building' | 'sent' | 'ready' | 'failed';

export type DeliverySummary = {
	id: number;
	title: string;
	status: DeliveryStatus;
	error: string | null;
	createdAt: string;
};

export type Me = { email: string; devices: { id: number; name: string }[] };

export type DeliveryRequest = {
	collectionId: string;
	params: Record<string, string>;
	/** Null keeps the book for download. */
	deviceId: number | null;
};

export type SubscriptionSummary = {
	id: number;
	title: string;
	feedUrl: string;
	/** Null when digests are kept for download. */
	deviceName: string | null;
};

export type SubscriptionRequest = { url: string; deviceId: number | null };
