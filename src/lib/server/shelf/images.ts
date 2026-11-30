import sharp from 'sharp';
import { fetchBytes } from './http';
import { loadFragment, serialize } from './xhtml';

export type ImageAsset = { file: string; bytes: Uint8Array };

const maxWidth = 1200;

/**
 * Downloads each image in a chapter and points it at a resized local copy. EPUBs
 * can't reference remote images, so images that fail to download are dropped.
 */
export async function embedImages(html: string, baseUrl: string, filePrefix: string) {
	const $ = loadFragment(html);
	const assets: ImageAsset[] = [];
	for (const node of $('img').toArray()) {
		const image = $(node);
		try {
			const source = await fetchBytes(new URL(image.attr('src') ?? '', baseUrl).href);
			const bytes = await sharp(source)
				.resize({ width: maxWidth, withoutEnlargement: true })
				.flatten({ background: '#ffffff' })
				.jpeg({ quality: 80 })
				.toBuffer();
			const file = `images/${filePrefix}-${assets.length + 1}.jpg`;
			assets.push({ file, bytes: new Uint8Array(bytes) });
			image.attr('src', file);
		} catch (error) {
			console.warn(`Dropping image ${image.attr('src')}: ${(error as Error).message}`);
			image.remove();
		}
	}
	return { html: serialize($), assets };
}

export function removeImages(html: string) {
	const $ = loadFragment(html);
	$('img').remove();
	return serialize($);
}
