import JSZip from 'jszip';
import sharp from 'sharp';
import { fetchBytes } from './http';
import { embedImages, removeImages, type ImageAsset } from './images';
import type { Book, Chapter, Popup } from './model';
import { chapterFile, linkedArticleFile, notesFile } from './model';
import { escapeXml } from './xhtml';

const stylesheet = `body { font-family: serif; line-height: 1.4; }
h1 { font-size: 1.5em; margin-bottom: 1em; }
.origin, .back, .sources-link { font-size: 0.85em; }
aside { margin: 1em 0; }
.url { font-size: 0.8em; word-wrap: break-word; overflow-wrap: anywhere; }
blockquote { margin: 0.5em 1.5em; }
table { border-collapse: collapse; }
td, th { border: 1px solid #999; padding: 0.2em 0.4em; }
`;

function page(title: string, body: string) {
	return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="UTF-8"/><title>${escapeXml(title)}</title><link rel="stylesheet" href="style.css"/></head>
<body>${body}</body>
</html>
`;
}

const linkedIndexFile = 'linked-index.xhtml';

function hasNotesPage(chapter: Chapter) {
	return chapter.notes.length || chapter.popups?.length || chapter.webLinks?.length;
}

function footnotes(heading: string, notes: Popup[] | undefined, chapterIndex: number) {
	if (!notes?.length) return '';
	return `<h2>${heading}</h2>${notes
		.map(
			(note) =>
				`<aside epub:type="footnote" id="${note.id}"><p><a href="${chapterFile(chapterIndex)}#${note.refId}">${escapeXml(note.title)}</a> ${note.html}</p></aside>`
		)
		.join('')}`;
}

function wrapTitle(title: string, maxLine = 18) {
	const lines: string[] = [];
	for (const word of title.split(/\s+/)) {
		const last = lines.at(-1);
		if (last !== undefined && (last + ' ' + word).length <= maxLine)
			lines[lines.length - 1] = `${last} ${word}`;
		else lines.push(word);
	}
	return lines;
}

function tspans(lines: string[], lineHeight: number) {
	return lines
		.map((line, i) => `<tspan x="800" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`)
		.join('');
}

async function renderCover(book: Book) {
	if (book.coverUrl) {
		try {
			const cover = await sharp(await fetchBytes(book.coverUrl))
				.jpeg({ quality: 85 })
				.toBuffer();
			return new Uint8Array(cover);
		} catch (error) {
			console.warn(`Drawing a cover instead of ${book.coverUrl}: ${(error as Error).message}`);
		}
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2560">
<rect width="100%" height="100%" fill="#f4efe6"/>
<rect x="80" y="80" width="1440" height="2400" fill="none" stroke="#2b2b2b" stroke-width="6"/>
<text x="800" y="900" font-family="Georgia, serif" font-size="120" text-anchor="middle" fill="#1d1d1d">${tspans(wrapTitle(book.title), 150)}</text>
<text x="800" y="2050" font-family="Georgia, serif" font-size="70" text-anchor="middle" fill="#3a3a3a">${tspans(wrapTitle(book.author, 28), 90)}</text>
</svg>`;
	return new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer());
}

function groupedLinked(book: Book) {
	const groups = new Map<string, { index: number; title: string }[]>();
	book.linked.forEach((article, index) => {
		groups.set(article.group, [
			...(groups.get(article.group) ?? []),
			{ index, title: article.title }
		]);
	});
	return groups;
}

/**
 * Writes an EPUB3 in reading order: title page, chapters, each chapter's sources
 * (moved out of the chapter so they don't interrupt reading), then the appendix of
 * linked articles with an index page grouped by source.
 */
export async function buildEpub(book: Book): Promise<Uint8Array> {
	const files: {
		path: string;
		content: string | Uint8Array;
		mediaType: string;
		id: string;
		inSpine: boolean;
		properties?: string;
	}[] = [];
	const addPage = (path: string, title: string, body: string, properties?: string) =>
		files.push({
			path,
			content: page(title, body),
			mediaType: 'application/xhtml+xml',
			id: path.replace(/\W/g, '_'),
			inSpine: true,
			properties
		});

	addPage(
		'title.xhtml',
		book.title,
		`<h1>${escapeXml(book.title)}</h1><p>${escapeXml(book.author)}</p><p class="origin">${escapeXml(book.description)}</p><p class="origin">Published by ${escapeXml(book.publisher)}. Prepared for personal reading by Shelf.</p>`
	);

	const images: ImageAsset[] = [];
	const embeddedImages = new Map<string, string>();
	for (const [index, chapter] of book.chapters.entries()) {
		const embedded = await embedImages(chapter.html, chapter.sourceUrl, embeddedImages);
		images.push(...embedded.assets);
		const sourcesLink = hasNotesPage(chapter)
			? `<p class="sources-link" id="end"><a href="${notesFile(index)}">${chapter.notes.length ? `Sources (${chapter.notes.length})` : 'Notes'} →</a></p>`
			: '';
		addPage(
			chapterFile(index),
			chapter.title,
			`<h1 id="top">${escapeXml(chapter.title)}</h1>${embedded.html}${sourcesLink}`
		);
	}

	for (const [index, chapter] of book.chapters.entries()) {
		if (!hasNotesPage(chapter)) continue;
		const items = chapter.notes
			.map((note) =>
				note.bookHref
					? `<li><a href="${note.bookHref}">${escapeXml(note.bookTitle ?? note.text)}</a><br/><span class="url">${escapeXml(note.url)}</span></li>`
					: `<li><span class="url">${escapeXml(note.url)}</span></li>`
			)
			.join('');
		addPage(
			notesFile(index),
			`Sources: ${chapter.title}`,
			`<h1 id="top">Sources: ${escapeXml(chapter.title)}</h1>${items ? `<ol>${items}</ol>` : ''}${footnotes('Scripture references', chapter.popups, index)}${footnotes('Links', chapter.webLinks, index)}<p class="back"><a href="${chapterFile(index)}#end">↩ Back to the end of ${escapeXml(chapter.title)}</a></p>`
		);
	}

	const groups = groupedLinked(book);
	if (book.linked.length) {
		const index = [...groups]
			.map(
				([group, articles], groupIndex) =>
					`<h2 id="group-${groupIndex}">${escapeXml(group)}</h2><ul>${articles
						.map(
							({ index, title }) =>
								`<li><a href="${linkedArticleFile(index)}">${escapeXml(title)}</a></li>`
						)
						.join('')}</ul>`
			)
			.join('');
		addPage(linkedIndexFile, 'Linked Articles', `<h1 id="top">Linked Articles</h1>${index}`);
		for (const [index, article] of book.linked.entries()) {
			const back = `<p class="back">${article.back ? `<a href="${article.back.href}">↩ Back to ${escapeXml(article.back.title)}</a> · ` : ''}<a href="${linkedIndexFile}">Linked Articles</a></p>`;
			addPage(
				linkedArticleFile(index),
				article.title,
				`<h1 id="top">${escapeXml(article.title)}</h1><p class="origin">${escapeXml(article.group)} · <span class="url">${escapeXml(article.sourceUrl)}</span></p>${back}${removeImages(article.html)}${back}`
			);
		}
	}

	const navItems = [`<li><a href="title.xhtml">${escapeXml(book.title)}</a></li>`];
	for (const [index, chapter] of book.chapters.entries()) {
		const item = `<li><a href="${chapterFile(index)}">${escapeXml(chapter.title)}</a></li>`;
		if (!chapter.section) navItems.push(item);
		else if (book.chapters[index - 1]?.section === chapter.section)
			navItems[navItems.length - 1] = navItems
				.at(-1)!
				.replace(/<\/ol><\/li>$/, `${item}</ol></li>`);
		else
			navItems.push(
				`<li><a href="${chapterFile(index)}">${escapeXml(chapter.section)}</a><ol>${item}</ol></li>`
			);
	}
	const withNotes = book.chapters.flatMap((chapter, index) =>
		hasNotesPage(chapter) ? [{ chapter, index }] : []
	);
	if (withNotes.length)
		navItems.push(
			`<li><a href="${notesFile(withNotes[0].index)}">Sources</a><ol>${withNotes
				.map(
					({ chapter, index }) =>
						`<li><a href="${notesFile(index)}">${escapeXml(chapter.title)}</a></li>`
				)
				.join('')}</ol></li>`
		);
	if (book.linked.length)
		navItems.push(
			`<li><a href="${linkedIndexFile}">Linked Articles</a><ol>${[...groups.keys()]
				.map(
					(group, groupIndex) =>
						`<li><a href="${linkedIndexFile}#group-${groupIndex}">${escapeXml(group)}</a></li>`
				)
				.join('')}</ol></li>`
		);
	files.push({
		path: 'nav.xhtml',
		content: page(
			'Contents',
			`<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${navItems.join('')}</ol></nav>`
		),
		mediaType: 'application/xhtml+xml',
		id: 'nav',
		inSpine: false,
		properties: 'nav'
	});

	files.push({
		path: 'style.css',
		content: stylesheet,
		mediaType: 'text/css',
		id: 'style',
		inSpine: false
	});
	files.push({
		path: 'cover.jpg',
		content: await renderCover(book),
		mediaType: 'image/jpeg',
		id: 'cover-image',
		inSpine: false,
		properties: 'cover-image'
	});
	for (const image of images)
		files.push({
			path: image.file,
			content: image.bytes,
			mediaType: 'image/jpeg',
			id: image.file.replace(/\W/g, '_'),
			inSpine: false
		});

	const manifest = files
		.map(
			(file) =>
				`<item id="${file.id}" href="${file.path}" media-type="${file.mediaType}"${file.properties ? ` properties="${file.properties}"` : ''}/>`
		)
		.join('\n    ');
	const spine = files
		.filter((file) => file.inSpine)
		.map((file) => `<itemref idref="${file.id}"/>`)
		.join('\n    ');
	const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
	const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:shelf:${escapeXml(book.id)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    <dc:creator>${escapeXml(book.author)}</dc:creator>
    <dc:publisher>${escapeXml(book.publisher)}</dc:publisher>
    <dc:description>${escapeXml(book.description)}</dc:description>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
    <meta name="cover" content="cover-image"/>
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine>
    ${spine}
  </spine>
</package>
`;

	const zip = new JSZip();
	zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
	zip.file(
		'META-INF/container.xml',
		`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`
	);
	zip.file('OEBPS/content.opf', opf);
	for (const file of files) zip.file(`OEBPS/${file.path}`, file.content);
	return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
