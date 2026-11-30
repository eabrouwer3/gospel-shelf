import { building } from '$app/env';
import { getRequestEvent } from '$app/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { db } from './db';
import * as schema from './db/schema';
import { sendEmail } from './shelf/delivery/email';

export const auth = betterAuth({
	/** `vite build` imports this module to analyse routes; the real secret is only needed at runtime. */
	secret: building ? 'build-time-placeholder' : process.env.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg', schema }),
	plugins: [
		sveltekitCookies(getRequestEvent),
		magicLink({
			sendMagicLink: async ({ email, url }) => {
				await sendEmail({
					to: email,
					subject: 'Sign in to Gospel Shelf',
					text: `Click to sign in to Gospel Shelf:\n\n${url}\n\nThe link expires in 5 minutes. If you didn't ask to sign in, you can ignore this email.`
				});
			}
		})
	]
});
