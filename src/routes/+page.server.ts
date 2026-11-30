import { formText } from '#lib/server/forms.ts';
import { auth } from '#lib/server/auth.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/catalog');
};

export const actions: Actions = {
	default: async ({ request }) => {
		const email = formText(await request.formData(), 'email');
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
			return fail(400, { email, error: 'Enter a valid email address.' });
		await auth.api.signInMagicLink({
			body: { email, callbackURL: '/catalog' },
			headers: request.headers
		});
		return { email, sent: true };
	}
};
