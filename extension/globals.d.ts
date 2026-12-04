import type { CapturedPage } from '../src/lib/api';

declare global {
	/** Defined in the page by capture.js. */
	var shelfCapture: (() => CapturedPage | null) | undefined;
}
