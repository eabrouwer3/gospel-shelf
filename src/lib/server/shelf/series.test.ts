import { describe, expect, it } from 'bun:test';
import { optionsForPage } from './collections';
import { detectSeries, pageLinks, splitPart } from './series';

const site = 'https://blog.example.org';
const links = [
	{ url: `${site}/a`, text: 'Walking the Coast, Part 1: Setting Out' },
	{ url: `${site}/c`, text: 'Walking the Coast, Part 3: Fog' },
	{ url: `${site}/b`, text: 'Walking the Coast, Part 2: Cliffs' },
	{ url: `${site}/b?again`, text: 'Walking the Coast, Part 2' },
	{ url: `${site}/other`, text: 'Baking Bread, Part 1' },
	{ url: 'https://elsewhere.org/x', text: 'Walking the Coast, Part 4' },
	{ url: `${site}/about`, text: 'About' }
];

describe('splitPart', () => {
	it('reads the series name and number from common patterns', () => {
		expect(splitPart('Walking the Coast, Part 12: Home')).toMatchObject({
			base: 'Walking the Coast',
			number: 12
		});
		expect(splitPart('Notes (3 of 7)')).toMatchObject({ base: 'Notes', number: 3 });
		expect(splitPart('Podcast #42 – Guests')).toMatchObject({ base: 'Podcast', number: 42 });
		expect(splitPart('An ordinary title')).toBeNull();
	});
});

describe('detectSeries', () => {
	it('orders the same-site parts of the page’s own series by number', () => {
		expect(detectSeries(`${site}/b`, 'Walking the Coast, Part 2: Cliffs', links)).toEqual({
			title: 'Walking the Coast',
			parts: [
				{ url: `${site}/a`, title: 'Part 1: Setting Out' },
				{ url: `${site}/b`, title: 'Part 2: Cliffs' },
				{ url: `${site}/c`, title: 'Part 3: Fog' }
			]
		});
	});

	it('needs three parts', () => {
		expect(detectSeries(`${site}/x`, 'Home', links.slice(0, 2))).toBeNull();
	});

	it('reads links out of page HTML', () => {
		expect(
			pageLinks('<p><a href="/a"> Part  1 </a><a href="#top">Top</a><a>none</a></p>', `${site}/x`)
		).toEqual([
			{ url: `${site}/a`, text: 'Part 1' },
			{ url: `${site}/x`, text: 'Top' }
		]);
	});
});

describe('optionsForPage', () => {
	it('adds the detected series after "This page"', () => {
		const [, series] = optionsForPage({ url: `${site}/a`, title: 'Walking the Coast', links });
		expect(series.label).toBe('Whole series: Walking the Coast (3 parts)');
		expect(JSON.parse(series.params.pages)).toHaveLength(3);
		expect(series.wantsCapture).toBe(false);
	});

	it('leaves sites with their own recipes alone', () => {
		const options = optionsForPage({
			url: 'https://www.churchofjesuschrist.org/study/liahona/2026/11/x',
			links: links.map((link) => ({
				...link,
				url: link.url.replace(site, 'https://www.churchofjesuschrist.org')
			}))
		});
		expect(options.map((option) => option.collectionId)).toEqual(['pages', 'liahona']);
	});
});
