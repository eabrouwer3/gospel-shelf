/** Reads a text field from submitted form data; file uploads and missing fields come back as ''. */
export function formText(form: FormData, name: string) {
	const value = form.get(name);
	return typeof value === 'string' ? value.trim() : '';
}
