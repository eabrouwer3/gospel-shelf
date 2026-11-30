import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const userAgent = 'gospel-shelf (+https://github.com/eabrouwer3/gospel-shelf)';
const cacheDir = process.env.SHELF_CACHE_DIR ?? '.cache/http';
const maxConcurrent = 4;

let active = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(run: () => Promise<T>): Promise<T> {
	if (active >= maxConcurrent) await new Promise<void>((resolve) => waiting.push(resolve));
	active++;
	try {
		return await run();
	} finally {
		active--;
		waiting.shift()?.();
	}
}

async function cachePath(url: string) {
	await mkdir(cacheDir, { recursive: true });
	const key = new Bun.CryptoHasher('sha256').update(url).digest('hex');
	return join(cacheDir, key);
}

/**
 * Fetches a URL through an on-disk cache, a small concurrency limit and retries,
 * so rebuilding a book doesn't hammer the source sites.
 * Throws on a non-2xx response after retries.
 */
export async function fetchBytes(url: string): Promise<Uint8Array> {
	const file = Bun.file(await cachePath(url));
	if (await file.exists()) return file.bytes();

	const bytes = await withSlot(async () => {
		for (let attempt = 0; ; attempt++) {
			const response = await fetch(url, { headers: { 'user-agent': userAgent } });
			if (response.ok) return new Uint8Array(await response.arrayBuffer());
			const retryable = response.status === 429 || response.status >= 500;
			if (!retryable || attempt >= 2) throw new Error(`GET ${url} failed: ${response.status}`);
			await Bun.sleep(1000 * 2 ** attempt);
		}
	});
	await Bun.write(file, bytes);
	return bytes;
}

export async function fetchText(url: string) {
	return new TextDecoder().decode(await fetchBytes(url));
}

export async function fetchJson<T>(url: string): Promise<T> {
	return JSON.parse(await fetchText(url)) as T;
}
