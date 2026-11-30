import { building } from '$app/env';
import { auth } from '#lib/server/auth.ts';
import { resumeDeliveries } from '#lib/server/deliveries.ts';
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';

const signedInOnly = ['/catalog', '/devices', '/deliveries'];

if (!building) await resumeDeliveries();

export const handle: Handle = async ({ event, resolve }) => {
	const session = await auth.api.getSession({ headers: event.request.headers });
	event.locals.user = session?.user;
	if (!event.locals.user && signedInOnly.some((path) => event.url.pathname.startsWith(path)))
		redirect(303, '/');
	return svelteKitHandler({ event, resolve, auth, building });
};
