import { building } from '$app/env';
import { auth } from '#lib/server/auth.ts';
import { resumeDeliveries } from '#lib/server/deliveries.ts';
import { startFeedChecks } from '#lib/server/subscriptions.ts';
import { userForToken } from '#lib/server/tokens.ts';
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';

const signedInOnly = ['/catalog', '/devices', '/deliveries', '/extension', '/subscriptions'];
/** Called by the browser extension with a bearer token, so any origin may read them (no cookies are involved). */
const crossOrigin = ['/api/', '/deliveries/'];
const corsHeaders = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, content-type',
	'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS'
};

if (!building) {
	await resumeDeliveries();
	startFeedChecks();
}

export const handle: Handle = async ({ event, resolve }) => {
	const cors = crossOrigin.some((path) => event.url.pathname.startsWith(path));
	if (cors && event.request.method === 'OPTIONS')
		return new Response(null, { status: 204, headers: corsHeaders });

	const bearer = event.request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
	event.locals.user = bearer
		? await userForToken(bearer)
		: (await auth.api.getSession({ headers: event.request.headers }))?.user;
	if (!event.locals.user && signedInOnly.some((path) => event.url.pathname.startsWith(path)))
		redirect(303, '/');
	const response = await svelteKitHandler({ event, resolve, auth, building });
	if (!cors) return response;
	const withCors = new Response(response.body, response);
	for (const [name, value] of Object.entries(corsHeaders)) withCors.headers.set(name, value);
	return withCors;
};
