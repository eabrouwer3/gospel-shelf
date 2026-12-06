import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { linkedModes } from '../api';
import { db } from './db';
import { device } from './db/schema';
import { canUseCollection, deliverySummaries, queueDelivery } from './deliveries';
import { collections, optionsForLink } from './shelf/collections';
import { listSubscriptions, subscribe, unsubscribe } from './subscriptions';

type User = { id: string; email: string };

const deviceParam = z
	.string()
	.optional()
	.describe(
		'E-reader name, or "download" to keep the EPUB for download. Defaults to the first e-reader.'
	);

const linkedParam = z
	.enum(linkedModes)
	.optional()
	.describe(
		'Pages the book links to: "none" (default) keeps them as web links, "excerpts" adds the opening of each, "full" adds each whole. Use excerpts or full only when the user asks for linked articles.'
	);

function text(value: unknown) {
	return {
		content: [
			{
				type: 'text' as const,
				text: typeof value === 'string' ? value : JSON.stringify(value, null, 2)
			}
		]
	};
}

async function devices(user: User) {
	return db
		.select({ id: device.id, name: device.name })
		.from(device)
		.where(eq(device.userId, user.id))
		.orderBy(asc(device.createdAt));
}

/** Resolves a device name from Claude to an id; null keeps the book for download. */
async function resolveDevice(user: User, name: string | undefined) {
	if (name?.toLowerCase() === 'download') return null;
	const owned = await devices(user);
	if (!name) return owned[0]?.id ?? null;
	const match = owned.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
	if (!match)
		throw new Error(
			`No e-reader named "${name}". Yours: ${owned.map((d) => d.name).join(', ') || 'none'}`
		);
	return match.id;
}

function available(user: User) {
	return collections.filter((collection) => canUseCollection(collection, user.email));
}

/** The tools Claude gets for one signed-in user. */
function createServer(user: User) {
	const server = new McpServer({ name: 'shelf', version: '0.1.0' });

	server.registerTool(
		'page_options',
		{
			title: 'What can be sent from a link',
			description:
				'Lists what Shelf can build from a web page, numbered: the page itself, and when it knows the site or spots a numbered series, the whole issue, book, series or volume. Also lists the user’s e-readers.',
			inputSchema: { url: z.string().url() },
			annotations: { readOnlyHint: true }
		},
		async ({ url }) => {
			const options = await optionsForLink(url, available(user));
			return text({
				options: options.map((option, index) => ({ option: index, label: option.label })),
				ereaders: (await devices(user)).map((entry) => entry.name)
			});
		}
	);

	server.registerTool(
		'send_to_ereader',
		{
			title: 'Send a link to the e-reader',
			description:
				'Builds a clean EPUB from a web page (or the bigger thing it belongs to) and emails it to the user’s Kindle or other e-reader. Use when the user shares a link and wants to read it on their Kindle. `option` is a number from page_options; leave it out for just this page.',
			inputSchema: {
				url: z.string().url(),
				option: z.number().int().min(0).optional(),
				device: deviceParam,
				linked: linkedParam
			}
		},
		async ({ url, option = 0, device: deviceName, linked = 'none' }) => {
			const options = await optionsForLink(url, available(user));
			const chosen = options[option];
			if (!chosen) throw new Error(`No option ${option} for ${url}; call page_options to see them`);
			const params = chosen.wantsCapture
				? { ...chosen.params, linked, pages: JSON.stringify([{ url }]) }
				: { ...chosen.params, linked };
			const deviceId = await resolveDevice(user, deviceName);
			const id = await queueDelivery(user, { collectionId: chosen.collectionId, params, deviceId });
			return text(
				`Queued “${chosen.label}” as delivery ${id}${deviceId === null ? ' for download in the Shelf portal' : ''}. It usually arrives within a few minutes; check with delivery_status.`
			);
		}
	);

	server.registerTool(
		'send_bundle',
		{
			title: 'Send several links as one book',
			description:
				'Builds one EPUB with a chapter per link, in the order given, and sends it to the e-reader.',
			inputSchema: {
				urls: z.array(z.string().url()).min(1).max(100),
				title: z.string().optional().describe('Book title; defaults to the first article'),
				device: deviceParam,
				linked: linkedParam
			}
		},
		async ({ urls, title, device: deviceName, linked = 'none' }) => {
			const deviceId = await resolveDevice(user, deviceName);
			const id = await queueDelivery(user, {
				collectionId: 'pages',
				params: {
					pages: JSON.stringify(urls.map((url) => ({ url }))),
					linked,
					...(title ? { title } : {})
				},
				deviceId
			});
			return text(`Queued a ${urls.length}-chapter book as delivery ${id}.`);
		}
	);

	server.registerTool(
		'delivery_status',
		{
			title: 'Recent deliveries',
			description:
				'Lists the user’s recent deliveries and whether each was sent, is still building or failed.',
			annotations: { readOnlyHint: true }
		},
		async () => text(await deliverySummaries(user.id, 10))
	);

	server.registerTool(
		'subscribe_feed',
		{
			title: 'Subscribe to a feed',
			description:
				'Subscribes to an RSS or Atom feed (or the feed a blog or site page advertises). New posts are sent once a day as one book; posts already published are not sent.',
			inputSchema: { url: z.string().url(), device: deviceParam }
		},
		async ({ url, device: deviceName }) => {
			const added = await subscribe(user.id, url, await resolveDevice(user, deviceName));
			return text(`Subscribed to ${added.title}.`);
		}
	);

	server.registerTool(
		'list_feeds',
		{
			title: 'Feed subscriptions',
			description: 'Lists the user’s feed subscriptions with their ids.',
			annotations: { readOnlyHint: true }
		},
		async () => text(await listSubscriptions(user.id))
	);

	server.registerTool(
		'unsubscribe_feed',
		{
			title: 'Unsubscribe from a feed',
			description: 'Stops a feed subscription, by the id from list_feeds.',
			inputSchema: { id: z.number().int() },
			annotations: { destructiveHint: true }
		},
		async ({ id }) => {
			await unsubscribe(user.id, id);
			return text('Unsubscribed.');
		}
	);

	return server;
}

/** Answers one MCP request statelessly: a fresh server and transport per request. */
export async function handleMcp(request: Request, user: User) {
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});
	await createServer(user).connect(transport);
	return transport.handleRequest(request);
}
