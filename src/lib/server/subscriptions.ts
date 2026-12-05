import { and, asc, eq, lt } from 'drizzle-orm';
import type { SubscriptionSummary } from '../api';
import { db } from './db';
import { device, subscription } from './db/schema';
import { requestDelivery } from './deliveries';
import { fetchFeed } from './shelf/feeds';

const checkEveryMs = 24 * 60 * 60 * 1000;
const maxItemsPerBook = 25;
const seenKept = 500;

export async function listSubscriptions(userId: string): Promise<SubscriptionSummary[]> {
	return db
		.select({
			id: subscription.id,
			title: subscription.title,
			feedUrl: subscription.feedUrl,
			deviceName: device.name
		})
		.from(subscription)
		.leftJoin(device, eq(subscription.deviceId, device.id))
		.where(eq(subscription.userId, userId))
		.orderBy(asc(subscription.createdAt));
}

/**
 * Subscribes to a feed (or the feed a page advertises). Items already in the feed count
 * as seen, so only what's published from now on is delivered.
 */
export async function subscribe(userId: string, url: string, deviceId: number | null) {
	const feed = await fetchFeed(url);
	const [row] = await db
		.insert(subscription)
		.values({
			userId,
			deviceId,
			feedUrl: feed.url,
			title: feed.title || new URL(feed.url).hostname,
			seen: feed.items.map((item) => item.id).slice(-seenKept)
		})
		.onConflictDoUpdate({
			target: [subscription.userId, subscription.feedUrl],
			set: { deviceId }
		})
		.returning({ id: subscription.id, title: subscription.title });
	return row;
}

export async function unsubscribe(userId: string, id: number) {
	await db
		.delete(subscription)
		.where(and(eq(subscription.id, id), eq(subscription.userId, userId)));
}

/** Delivers the new items of every subscription not checked in the last day, as one book each. */
export async function checkSubscriptions() {
	const due = await db
		.select()
		.from(subscription)
		.where(lt(subscription.checkedAt, new Date(Date.now() - checkEveryMs)));
	for (const row of due) {
		try {
			const feed = await fetchFeed(row.feedUrl);
			const seen = new Set(row.seen);
			const unseen = feed.items.filter((item) => !seen.has(item.id));
			const fresh = unseen.slice(0, maxItemsPerBook);
			if (fresh.length) {
				const date = new Date().toLocaleDateString('en-US', { dateStyle: 'medium' });
				await requestDelivery({
					userId: row.userId,
					deviceId: row.deviceId,
					collectionId: 'pages',
					params: {
						pages: JSON.stringify(fresh.toReversed()),
						title: fresh.length === 1 ? (fresh[0].title ?? row.title) : `${row.title}, ${date}`
					}
				});
			}
			await db
				.update(subscription)
				.set({
					checkedAt: new Date(),
					seen: [...row.seen, ...unseen.map((item) => item.id)].slice(-seenKept)
				})
				.where(eq(subscription.id, row.id));
		} catch (error) {
			console.error(`Checking feed ${row.feedUrl} failed`, error);
		}
	}
}

/** Checks feeds hourly in this process; each subscription is only due once a day. */
export function startFeedChecks() {
	const run = () => void checkSubscriptions().catch((error) => console.error(error));
	setTimeout(run, 60 * 1000);
	setInterval(run, 60 * 60 * 1000);
}
