import { Resend } from 'resend';

/** Resend rejects messages over about 40 MB once attachments are base64-encoded. */
export const maxAttachmentBytes = 30 * 1024 * 1024;

export async function sendEmail(message: {
	to: string;
	subject: string;
	text: string;
	attachment?: { fileName: string; bytes: Uint8Array };
}) {
	const apiKey = process.env.RESEND_API_KEY;
	const from = process.env.SHELF_FROM_EMAIL;
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and SHELF_FROM_EMAIL must be set');
	const { attachment } = message;
	if (attachment && attachment.bytes.byteLength > maxAttachmentBytes)
		throw new Error(
			`${attachment.fileName} is ${attachment.bytes.byteLength} bytes, over the email limit`
		);

	const { error } = await new Resend(apiKey).emails.send({
		from,
		to: message.to,
		subject: message.subject,
		text: message.text,
		attachments: attachment
			? [{ filename: attachment.fileName, content: Buffer.from(attachment.bytes) }]
			: undefined
	});
	if (error) throw new Error(`Resend rejected the email: ${error.message}`);
}

export function emailBook(options: {
	to: string;
	fileName: string;
	bytes: Uint8Array;
	title: string;
}) {
	return sendEmail({
		to: options.to,
		subject: options.title,
		text: `${options.title}, delivered by Gospel Shelf.`,
		attachment: { fileName: options.fileName, bytes: options.bytes }
	});
}
