import { formText } from '#lib/server/forms.ts';
import { db } from '#lib/server/db/index.ts';
import { device } from '#lib/server/db/schema.ts';
import { sendTestDocument } from '#lib/server/deliveries.ts';
import { fail } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	devices: await db
		.select()
		.from(device)
		.where(eq(device.userId, locals.user!.id))
		.orderBy(asc(device.createdAt)),
	senderAddress:
		process.env.SHELF_FROM_EMAIL?.match(/<([^>]+)>/)?.[1] ?? process.env.SHELF_FROM_EMAIL
});

export const actions: Actions = {
	add: async ({ request, locals }) => {
		const form = await request.formData();
		const name = formText(form, 'name') || 'My e-reader';
		const address = formText(form, 'address').toLowerCase();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
			return fail(400, { address, error: 'Enter the e-reader’s email address.' });
		await db.insert(device).values({ userId: locals.user!.id, name, address });
	},
	remove: async ({ request, locals }) => {
		const id = Number((await request.formData()).get('id'));
		await db.delete(device).where(and(eq(device.id, id), eq(device.userId, locals.user!.id)));
	},
	test: async ({ request, locals }) => {
		const id = Number((await request.formData()).get('id'));
		try {
			await sendTestDocument(locals.user!.id, id);
		} catch (error) {
			return fail(500, { error: (error as Error).message });
		}
		return { testSent: id };
	}
};
