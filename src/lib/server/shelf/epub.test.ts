import { describe, expect, it } from 'bun:test';
import JSZip from 'jszip';
import { buildEpub } from './epub';
import { sampleBook as book } from './fixtures/sample-book';

const zip = await JSZip.loadAsync(await buildEpub(book));
const xhtml = Object.keys(zip.files).filter((path) => path.endsWith('.xhtml'));

describe('buildEpub', () => {
	it('stores the mimetype first and uncompressed', async () => {
		const raw = await buildEpub(book);
		expect(new TextDecoder().decode(raw.slice(30, 38))).toBe('mimetype');
		expect(await zip.file('mimetype')!.async('string')).toBe('application/epub+zip');
	});

	it('puts sources after all chapters instead of inside them', async () => {
		const opf = await zip.file('OEBPS/content.opf')!.async('string');
		const spine = [...opf.matchAll(/itemref idref="([^"]+)"/g)].map((match) => match[1]);
		expect(spine).toEqual([
			'title_xhtml',
			'chapter_001_xhtml',
			'chapter_002_xhtml',
			'notes_001_xhtml',
			'linked_index_xhtml',
			'linked_0001_xhtml'
		]);
		expect(await zip.file('OEBPS/chapter-001.xhtml')!.async('string')).not.toContain(
			'example.org/b'
		);
	});

	it('resolves every internal link to an existing file and anchor', async () => {
		const pages = new Map(
			await Promise.all(
				xhtml.map(
					async (path) =>
						[path.replace('OEBPS/', ''), await zip.file(path)!.async('string')] as const
				)
			)
		);
		for (const [path, content] of pages) {
			for (const [, href] of content.matchAll(/href="([^"]+\.xhtml(?:#[^"]*)?)"/g)) {
				const [file, anchor] = href.split('#');
				expect(pages.has(file), `${path} → ${href}`).toBe(true);
				if (anchor) expect(pages.get(file), `${path} → ${href}`).toContain(`id="${anchor}"`);
			}
		}
	});
});
