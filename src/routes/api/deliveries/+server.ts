import type { DeliveryRequest, DeliverySummary } from '#lib/api.ts';
import { apiUser } from '#lib/server/api.ts';
import {
	canUseCollection,
	recentDeliveries,
	requestDelivery,
	userOwnsDevice
} from '#lib/server/deliveries.ts';
import { findCollection } from '#lib/server/shelf/collections.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const user = apiUser(locals);
	const rows = await recentDeliveries(user.id, 8);
	return json(
		rows.map((row): DeliverySummary => ({
			id: row.id,
			title: row.title ?? findCollection(row.collectionId)?.title ?? row.collectionId,
			status: row.status,
			error: row.error,
			createdAt: row.createdAt.toISOString()
		}))
	);
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = apiUser(locals);
	const body = (await request.json()) as Partial<DeliveryRequest>;
	const collection = findCollection(body.collectionId ?? '');
	if (!collection || !canUseCollection(collection, user.email))
		error(404, 'That recipe isn’t available');

	const params = body.params ?? {};
	if (Object.values(params).some((value) => typeof value !== 'string'))
		error(400, 'Params must be strings');
	const missing = collection.params.find((param) => param.required && !params[param.name]);
	if (missing) error(400, `Missing ${missing.name}`);

	const deviceId = body.deviceId ?? null;
	if (deviceId !== null && !(await userOwnsDevice(user.id, deviceId)))
		error(400, 'Pick one of your e-readers');

	const id = await requestDelivery({
		userId: user.id,
		deviceId,
		collectionId: collection.id,
		params
	});
	return json({ id }, { status: 201 });
};
