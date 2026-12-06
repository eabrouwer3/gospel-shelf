import type { CapturedPage, LinkedMode } from '../src/lib/api';

export type Settings = { server: string; token: string };

export const defaultServer = 'https://shelf.ebrouwer.dev';

export type Stored = Partial<Settings> & {
	deviceId?: string;
	linked?: LinkedMode;
	bundle?: CapturedPage[];
};

export async function load(): Promise<Stored> {
	return chrome.storage.local.get<Stored>(null);
}

export async function save(values: Stored) {
	await chrome.storage.local.set(values);
}

/** Calls the Shelf server with the extension's token; throws the server's error message. */
export async function request(settings: Settings, path: string, init: RequestInit = {}) {
	const response = await fetch(new URL(path, settings.server), {
		...init,
		headers: {
			authorization: `Bearer ${settings.token}`,
			...(init.body ? { 'content-type': 'application/json' } : {})
		}
	});
	if (!response.ok) {
		const body = (await response.json().catch(() => null)) as { message?: string } | null;
		throw new Error(body?.message ?? `${response.status} ${response.statusText}`);
	}
	return response;
}

export async function requestJson<T>(settings: Settings, path: string, init?: RequestInit) {
	return (await (await request(settings, path, init)).json()) as T;
}
