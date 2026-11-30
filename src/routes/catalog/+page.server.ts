import { formText } from '#lib/server/forms.ts';
import { db } from '#lib/server/db/index.ts';
import { delivery, device } from '#lib/server/db/schema.ts';
import { canUseCollection, requestDelivery } from '#lib/server/deliveries.ts';
import { collections, findCollection } from '#lib/server/shelf/collections.ts';
import { fail } from '@sveltejs/kit';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user!;
	return {
		collections: collections
			.filter((collection) => canUseCollection(collection, user.email))
			.map(({ id, title, permission, params }) => ({ id, title, permission, params })),
		devices: await db
			.select({ id: device.id, name: device.name })
			.from(device)
			.where(eq(device.userId, user.id))
			.orderBy(asc(device.createdAt)),
		deliveries: await db
			.select()
			.from(delivery)
			.where(eq(delivery.userId, user.id))
			.orderBy(desc(delivery.createdAt))
			.limit(20)
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const user = locals.user!;
		const form = await request.formData();
		const collection = findCollection(formText(form, 'collectionId'));
		if (!collection || !canUseCollection(collection, user.email))
			return fail(404, { error: 'That collection isn’t available.' });

		const params: Record<string, string> = {};
		for (const param of collection.params) {
			const value = formText(form, param.name);
			if (value) params[param.name] = value;
			else if (param.required) return fail(400, { error: `Fill in ${param.name}.` });
		}

		const deviceValue = formText(form, 'deviceId');
		const deviceId = deviceValue === 'download' ? null : Number(deviceValue);
		if (deviceId !== null) {
			const [owned] = await db
				.select({ id: device.id })
				.from(device)
				.where(and(eq(device.id, deviceId), eq(device.userId, user.id)));
			if (!owned) return fail(400, { error: 'Pick one of your e-readers.' });
		}

		await requestDelivery({ userId: user.id, deviceId, collectionId: collection.id, params });
		return { requested: collection.title };
	}
};
