import { and, desc, eq } from 'drizzle-orm';
import { db } from './db';
import { apiToken, user } from './db/schema';

function hash(token: string) {
	return new Bun.CryptoHasher('sha256').update(token).digest('hex');
}

/** Creates a token for the browser extension and returns it; only its hash is kept, so it can't be shown again. */
export async function createToken(userId: string, name: string) {
	const token = `shelf_${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')}`;
	await db.insert(apiToken).values({ userId, name, tokenHash: hash(token) });
	return token;
}

export function listTokens(userId: string) {
	return db
		.select({
			id: apiToken.id,
			name: apiToken.name,
			createdAt: apiToken.createdAt,
			lastUsedAt: apiToken.lastUsedAt
		})
		.from(apiToken)
		.where(eq(apiToken.userId, userId))
		.orderBy(desc(apiToken.createdAt));
}

export async function revokeToken(userId: string, id: number) {
	await db.delete(apiToken).where(and(eq(apiToken.id, id), eq(apiToken.userId, userId)));
}

export async function userForToken(token: string) {
	const [row] = await db
		.select({ user, id: apiToken.id })
		.from(apiToken)
		.innerJoin(user, eq(apiToken.userId, user.id))
		.where(eq(apiToken.tokenHash, hash(token)));
	if (!row) return undefined;
	await db.update(apiToken).set({ lastUsedAt: new Date() }).where(eq(apiToken.id, row.id));
	return row.user;
}
