import type { Me } from '#lib/api.ts';
import { apiUser } from '#lib/server/api.ts';
import { db } from '#lib/server/db/index.ts';
import { device } from '#lib/server/db/schema.ts';
import { json } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const user = apiUser(locals);
	const devices = await db
		.select({ id: device.id, name: device.name })
		.from(device)
		.where(eq(device.userId, user.id))
		.orderBy(asc(device.createdAt));
	return json({ email: user.email, devices } satisfies Me);
};
