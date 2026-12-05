import { handleMcp } from '#lib/server/mcp.ts';
import { userForToken } from '#lib/server/tokens.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * The Claude connector. claude.ai's custom connectors can't send a header, so the token
 * may also be the last path segment: /mcp/shelf_….
 */
const handler: RequestHandler = async ({ locals, params, request }) => {
	const user = params.token ? await userForToken(params.token) : locals.user;
	if (!user) error(401, 'Missing or revoked Shelf token');
	return handleMcp(request, user);
};

export const GET = handler;
export const POST = handler;
export const DELETE = handler;
