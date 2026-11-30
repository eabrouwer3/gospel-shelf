import { materializeLinks } from './links';
import type { Book } from './model';
import { churchLinks } from './sources/church';
import { cleanSeriesPost, fairLinks, fetchBlogPost, fetchSeriesIndex } from './sources/fair';
import { interpreterLinks } from './sources/interpreter';

/** `open` collections may be shown to anyone; the rest only to allowlisted users until the publisher grants permission. */
export type Permission = 'open' | 'pending' | 'private';

export type Collection = {
	id: string;
	title: string;
	permission: Permission;
	build(): Promise<Book>;
};

const linkSources = [fairLinks, churchLinks, interpreterLinks];

export const collections: Collection[] = [
	{
		id: 'fair-ces-rebuttal',
		title: 'The CES Letter Rebuttal',
		permission: 'pending',
		async build() {
			const entries = await fetchSeriesIndex(
				'https://www.fairlatterdaysaints.org/answers/Sarah_Allen_CES_Response_Posts',
				'The CES Letter Rebuttal'
			);
			const chapters = await Promise.all(
				entries.map(async (entry) => {
					const post = await fetchBlogPost(entry.url);
					return {
						title: entry.title,
						sourceUrl: entry.url,
						...cleanSeriesPost(post.content.rendered)
					};
				})
			);
			return {
				id: 'fair-ces-rebuttal',
				title: 'The CES Letter Rebuttal',
				author: 'Sarah Allen',
				publisher: 'FAIR (fairlatterdaysaints.org)',
				description:
					'A 69-part response to the CES Letter, originally published on the FAIR blog, 2021–2022.',
				...(await materializeLinks(chapters, linkSources))
			};
		}
	}
];

export function findCollection(id: string) {
	return collections.find((collection) => collection.id === id);
}
