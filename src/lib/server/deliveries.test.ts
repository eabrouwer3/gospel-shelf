import { describe, expect, it } from 'bun:test';
import type { Collection } from './shelf/collections';

process.env.SHELF_ALLOWLIST = 'family@example.com, Me@Example.com';
const { canUseCollection } = await import('./deliveries');

const collection = (permission: Collection['permission']) => ({ permission }) as Collection;

describe('canUseCollection', () => {
	it('offers open collections to everyone', () => {
		expect(canUseCollection(collection('open'), 'stranger@example.com')).toBe(true);
	});

	it('offers collections awaiting permission only to allowlisted emails, ignoring case', () => {
		expect(canUseCollection(collection('pending'), 'stranger@example.com')).toBe(false);
		expect(canUseCollection(collection('pending'), 'me@example.com')).toBe(true);
		expect(canUseCollection(collection('private'), 'FAMILY@example.com')).toBe(true);
	});
});
