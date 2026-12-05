import type { DeliveryRequest } from '#lib/api.ts';
import { apiUser } from '#lib/server/api.ts';
import { deliverySummaries, queueDelivery } from '#lib/server/deliveries.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) =>
	json(await deliverySummaries(apiUser(locals).id, 8));

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = apiUser(locals);
	const body = (await request.json()) as Partial<DeliveryRequest>;
	try {
		const id = await queueDelivery(user, {
			collectionId: body.collectionId ?? '',
			params: body.params ?? {},
			deviceId: body.deviceId ?? null
		});
		return json({ id }, { status: 201 });
	} catch (cause) {
		error(400, (cause as Error).message);
	}
};
