import JSZip from 'jszip';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * Builds the browser extension for Firefox (and Zen) and for Chromium browsers into
 * build/extension/<browser>/, plus a zip of each for signing or the web stores.
 */
const source = 'extension';
const outRoot = 'build/extension';
const manifest = (await Bun.file(join(source, 'manifest.json')).json()) as Record<string, unknown>;
const icon = await Bun.file(join(source, 'icon.svg')).bytes();

for (const browser of ['firefox', 'chrome'] as const) {
	const out = join(outRoot, browser);
	await rm(out, { recursive: true, force: true });
	const result = await Bun.build({
		entrypoints: [join(source, 'popup.ts'), join(source, 'capture.ts')],
		outdir: out,
		target: 'browser',
		format: 'iife'
	});
	if (!result.success) throw new AggregateError(result.logs, 'Extension build failed');

	for (const file of ['popup.html', 'popup.css'])
		await Bun.write(join(out, file), Bun.file(join(source, file)));
	for (const size of [16, 32, 48, 128])
		await Bun.write(
			join(out, `icon-${size}.png`),
			await sharp(icon, { density: 300 }).resize(size, size).png().toBuffer()
		);
	const { browser_specific_settings, ...common } = manifest;
	await Bun.write(
		join(out, 'manifest.json'),
		JSON.stringify(
			browser === 'firefox' ? { ...common, browser_specific_settings } : common,
			null,
			2
		)
	);

	const zip = new JSZip();
	for (const file of await readdir(out)) zip.file(file, await Bun.file(join(out, file)).bytes());
	await Bun.write(
		join(outRoot, `shelf-${browser}.zip`),
		await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
	);
	console.log(`Built ${out} and ${outRoot}/shelf-${browser}.zip`);
}
