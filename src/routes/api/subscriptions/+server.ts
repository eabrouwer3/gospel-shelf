import type { SubscriptionRequest } from '#lib/api.ts';
import { apiUser } from '#lib/server/api.ts';
import { userOwnsDevice } from '#lib/server/deliveries.ts';
import { listSubscriptions, subscribe } from '#lib/server/subscriptions.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) =>
	json(await listSubscriptions(apiUser(locals).id));

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = apiUser(locals);
	const body = (await request.json()) as Partial<SubscriptionRequest>;
	const deviceId = body.deviceId ?? null;
	if (deviceId !== null && !(await userOwnsDevice(user.id, deviceId)))
		error(400, 'Pick one of your e-readers');
	try {
		return json(await subscribe(user.id, body.url ?? '', deviceId), { status: 201 });
	} catch (cause) {
		error(400, (cause as Error).message);
	}
};
