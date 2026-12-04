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

/** Something the server can build from a page, e.g. "This page" or "Whole issue: Liahona, November 2026". */
export type PageOption = {
	collectionId: string;
	label: string;
	params: Record<string, string>;
	/** The extension should attach the captured page as the `pages` param. */
	wantsCapture: boolean;
};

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
