import { apiUser } from '#lib/server/api.ts';
import { unsubscribe } from '#lib/server/subscriptions.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = async ({ locals, params }) => {
	await unsubscribe(apiUser(locals).id, Number(params.id));
	return new Response(null, { status: 204 });
};
