import sharp from 'sharp';
import { fetchBytes } from './http';
import { loadFragment, serialize } from './xhtml';

export type ImageAsset = { file: string; bytes: Uint8Array };

const maxWidth = 800;

/**
 * Downloads each image in a chapter and points it at a resized local copy. EPUBs
 * can't reference remote images, so images that fail to download are dropped.
 * `embedded` maps source URLs to files already in the book, so an image reused
 * across chapters (lesson icons, mastheads) is stored once.
 */
export async function embedImages(html: string, baseUrl: string, embedded: Map<string, string>) {
	const $ = loadFragment(html);
	const assets: ImageAsset[] = [];
	for (const node of $('img').toArray()) {
		const image = $(node);
		const url = new URL(image.attr('src') ?? '', baseUrl).href;
		try {
			let file = embedded.get(url);
			if (!file) {
				const bytes = await sharp(await fetchBytes(url))
					.resize({ width: maxWidth, withoutEnlargement: true })
					.flatten({ background: '#ffffff' })
					.jpeg({ quality: 70, mozjpeg: true })
					.toBuffer();
				file = `images/image-${embedded.size + 1}.jpg`;
				embedded.set(url, file);
				assets.push({ file, bytes: new Uint8Array(bytes) });
			}
			image.attr('src', file);
		} catch (error) {
			console.warn(`Dropping image ${url}: ${(error as Error).message}`);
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
