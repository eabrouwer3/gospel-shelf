import { error } from '@sveltejs/kit';

/** The extension's signed-in user, or a 401 the extension shows as "check your token". */
export function apiUser(locals: App.Locals) {
	if (!locals.user) error(401, 'The extension token is missing or was revoked');
	return locals.user;
}
