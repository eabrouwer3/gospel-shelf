import type { PageInfo } from '#lib/api.ts';
import { apiUser } from '#lib/server/api.ts';
import { canUseCollection } from '#lib/server/deliveries.ts';
import { collections, optionsForPage } from '#lib/server/shelf/collections.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

function available(locals: App.Locals) {
	const user = apiUser(locals);
	return collections.filter((collection) => canUseCollection(collection, user.email));
}

export const GET: RequestHandler = ({ locals, url }) =>
	json(optionsForPage({ url: url.searchParams.get('url') ?? '' }, available(locals)));

/** The extension posts the tab's title and links too, so series can be detected. */
export const POST: RequestHandler = async ({ locals, request }) =>
	json(optionsForPage((await request.json()) as PageInfo, available(locals)));
