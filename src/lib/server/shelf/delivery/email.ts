import { Resend } from 'resend';

/** Resend rejects messages over about 40 MB once attachments are base64-encoded. */
export const maxAttachmentBytes = 30 * 1024 * 1024;

export async function emailBook(options: {
	to: string;
	fileName: string;
	bytes: Uint8Array;
	title: string;
}) {
	const apiKey = process.env.RESEND_API_KEY;
	const from = process.env.SHELF_FROM_EMAIL;
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and SHELF_FROM_EMAIL must be set');
	if (options.bytes.byteLength > maxAttachmentBytes)
		throw new Error(
			`${options.fileName} is ${options.bytes.byteLength} bytes, over the email limit`
		);

	const { error } = await new Resend(apiKey).emails.send({
		from,
		to: options.to,
		subject: options.title,
		text: `${options.title}, delivered by Gospel Shelf.`,
		attachments: [{ filename: options.fileName, content: Buffer.from(options.bytes) }]
	});
	if (error) throw new Error(`Resend rejected the email: ${error.message}`);
}
