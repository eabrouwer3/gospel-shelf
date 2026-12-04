import { formText } from '#lib/server/forms.ts';
import { createToken, listTokens, revokeToken } from '#lib/server/tokens.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	tokens: await listTokens(locals.user!.id)
});

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const name = formText(await request.formData(), 'name') || 'Browser extension';
		return { token: await createToken(locals.user!.id, name) };
	},
	revoke: async ({ request, locals }) => {
		await revokeToken(locals.user!.id, Number((await request.formData()).get('id')));
	}
};
