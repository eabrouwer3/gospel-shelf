import { apiUser } from '#lib/server/api.ts';
import { canUseCollection } from '#lib/server/deliveries.ts';
import { collections, optionsForUrl } from '#lib/server/shelf/collections.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const user = apiUser(locals);
	const available = collections.filter((collection) => canUseCollection(collection, user.email));
	return json(optionsForUrl(url.searchParams.get('url') ?? '', available));
};
