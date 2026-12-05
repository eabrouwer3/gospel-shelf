import { db } from '#lib/server/db/index.ts';
import { device } from '#lib/server/db/schema.ts';
import { userOwnsDevice } from '#lib/server/deliveries.ts';
import { formText } from '#lib/server/forms.ts';
import { listSubscriptions, subscribe, unsubscribe } from '#lib/server/subscriptions.ts';
import { fail } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	subscriptions: await listSubscriptions(locals.user!.id),
	devices: await db
		.select({ id: device.id, name: device.name })
		.from(device)
		.where(eq(device.userId, locals.user!.id))
		.orderBy(asc(device.createdAt))
});

export const actions: Actions = {
	add: async ({ request, locals }) => {
		const form = await request.formData();
		const deviceValue = formText(form, 'deviceId');
		const deviceId = deviceValue === 'download' ? null : Number(deviceValue);
		if (deviceId !== null && !(await userOwnsDevice(locals.user!.id, deviceId)))
			return fail(400, { error: 'Pick one of your e-readers.' });
		try {
			const added = await subscribe(locals.user!.id, formText(form, 'url'), deviceId);
			return { added: added.title };
		} catch (error) {
			return fail(400, { error: (error as Error).message });
		}
	},
	remove: async ({ request, locals }) => {
		await unsubscribe(locals.user!.id, Number((await request.formData()).get('id')));
	}
};
