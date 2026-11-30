import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';

const keptTags = new Set([
	'p',
	'br',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'em',
	'strong',
	'i',
	'b',
	'u',
	's',
	'sub',
	'sup',
	'blockquote',
	'ul',
	'ol',
	'li',
	'a',
	'img',
	'table',
	'thead',
	'tbody',
	'tfoot',
	'tr',
	'th',
	'td',
	'caption',
	'figure',
	'figcaption',
	'hr',
	'span',
	'div',
	'pre',
	'code',
	'cite',
	'small',
	'dl',
	'dt',
	'dd'
]);
const droppedTags = new Set([
	'script',
	'style',
	'iframe',
	'noscript',
	'form',
	'button',
	'input',
	'select',
	'textarea',
	'svg',
	'video',
	'audio',
	'object',
	'embed',
	'nav',
	'header',
	'footer',
	'link',
	'meta'
]);
const keptAttributes: Record<string, string[]> = {
	a: ['href'],
	img: ['src', 'alt'],
	td: ['colspan', 'rowspan'],
	th: ['colspan', 'rowspan']
};
const inlineTags = new Set([
	'a',
	'span',
	'em',
	'strong',
	'i',
	'b',
	'u',
	's',
	'sub',
	'sup',
	'small',
	'cite',
	'code'
]);
const blockSelector =
	'p, div, blockquote, ul, ol, li, table, h1, h2, h3, h4, h5, h6, hr, pre, figure, dl';
const voidTags = new Set(['br', 'hr', 'img']);

function moveIdToAncestor(element: cheerio.Cheerio<AnyNode>) {
	const id = element.attr('id');
	const ancestor = element
		.parents()
		.filter((_, node) => !('attribs' in node && node.attribs.id))
		.first();
	if (id && ancestor.length) ancestor.attr('id', id);
}

function unwrap(element: cheerio.Cheerio<AnyNode>) {
	moveIdToAncestor(element);
	element.replaceWith(element.contents());
}

function toXmlId(id: string) {
	const cleaned = id.replace(/[^\w.-]/g, '_');
	return /^[A-Za-z_]/.test(cleaned) ? cleaned : `_${cleaned}`;
}

export function loadFragment(html: string) {
	return cheerio.load(html, null, false);
}

/**
 * Serializes as XHTML, but writes empty non-void elements as `<h3></h3>` rather than
 * `<h3/>`: the pipeline re-parses its own output with an HTML parser, which reads
 * `<h3/>` as an opening tag and nests everything after it.
 */
export function serialize($: cheerio.CheerioAPI, node?: AnyNode) {
	const xml = node ? $.xml(node) : $.xml();
	return xml.replace(/<(?!(?:br|hr|img)\b)([a-z][a-z0-9]*)((?:\s[^>]*)?)\/>/g, '<$1$2></$1>');
}

/**
 * Reduces arbitrary site HTML to a small, EPUB-safe tag and attribute set and
 * serializes it as XHTML. Unknown tags are unwrapped (children kept); dangerous
 * or interactive ones are removed entirely. The output is also fixed up to be valid
 * XHTML: block elements are never nested in inline ones, ids are unique XML names,
 * same-page links point at ids that exist, and empty elements are dropped.
 */
export function sanitize(html: string): string {
	const $ = loadFragment(html);
	$('*').each((_, node) => {
		if (!('tagName' in node)) return;
		const tag = node.tagName.toLowerCase();
		const element = $(node);
		if (droppedTags.has(tag)) {
			element.remove();
			return;
		}
		if (!keptTags.has(tag)) {
			unwrap(element);
			return;
		}
		if (tag === 'a' && node.attribs.name && !node.attribs.id) element.attr('id', node.attribs.name);
		const allowed = keptAttributes[tag] ?? [];
		for (const name of Object.keys(node.attribs)) {
			if (name !== 'id' && !allowed.includes(name)) element.removeAttr(name);
		}
		if (node.attribs.id) element.attr('id', toXmlId(node.attribs.id));
		const href = element.attr('href');
		if (href?.startsWith('#')) element.attr('href', `#${toXmlId(href.slice(1))}`);
		if (tag === 'img' && !element.attr('src')) element.remove();
	});

	for (const node of $('*').toArray().reverse()) {
		if (!('tagName' in node)) continue;
		const element = $(node);
		if (inlineTags.has(node.tagName) && element.find(blockSelector).length) unwrap(element);
		else if (/^(p|h[1-6])$/.test(node.tagName) && element.find(blockSelector).length)
			node.tagName = 'div';
		else if (['ol', 'ul'].includes(node.tagName) && element.parent().is('ol, ul'))
			element.wrap('<li></li>');
		else if (node.tagName === 'dl' && !element.children('dt').length) {
			node.tagName = 'div';
			element.children('dd').each((_, dd) => {
				if ('tagName' in dd) dd.tagName = 'div';
			});
		}
	}

	$('figure').each((_, figure) => {
		const [caption, ...extra] = $(figure).children('figcaption').toArray();
		for (const node of extra) node.tagName = 'div';
		if (caption) $(figure).append(caption);
	});

	const seenIds = new Set<string>();
	$('[id]').each((_, node) => {
		const id = $(node).attr('id')!;
		if (seenIds.has(id)) $(node).removeAttr('id');
		seenIds.add(id);
	});

	for (const node of $('*').toArray().reverse()) {
		if (!('tagName' in node) || voidTags.has(node.tagName)) continue;
		const element = $(node);
		const isEmpty =
			!element
				.text()
				.replace(/\u00a0/g, ' ')
				.trim() && !element.find('img').length;
		if (!isEmpty) continue;
		if (['td', 'th'].includes(node.tagName)) {
			element.text('\u00a0');
			continue;
		}
		moveIdToAncestor(element);
		element.remove();
	}

	const ids = new Set(
		$('[id]')
			.toArray()
			.map((node) => $(node).attr('id'))
	);
	$('a[href^="#"]').each((_, node) => {
		const link = $(node);
		if (ids.has(link.attr('href')!.slice(1))) return;
		if (link.attr('id')) link.removeAttr('href');
		else link.replaceWith(link.contents());
	});
	$('a:not([href]):not([id])').each((_, node) => {
		$(node).replaceWith($(node).contents());
	});
	return serialize($).trim();
}

export function escapeXml(text: string) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}
