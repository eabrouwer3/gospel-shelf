import { parseArgs } from 'node:util';
import { collections, findCollection } from '../src/lib/server/shelf/collections';
import { emailBook } from '../src/lib/server/shelf/delivery/email';
import { buildEpub } from '../src/lib/server/shelf/epub';

const usage = `Usage:
  bun shelf list
  bun shelf build <collection> [-o out.epub]
  bun shelf send <collection> --to you@kindle.com`;

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { out: { type: 'string', short: 'o' }, to: { type: 'string' } }
});
const [command, collectionId] = positionals;

if (command === 'list') {
	for (const collection of collections)
		console.log(
			`${collection.id.padEnd(24)} ${collection.permission.padEnd(8)} ${collection.title}`
		);
	process.exit(0);
}

const collection = collectionId ? findCollection(collectionId) : undefined;
if (!['build', 'send'].includes(command) || !collection || (command === 'send' && !values.to)) {
	console.error(usage);
	process.exit(1);
}

const book = await collection.build();
const bytes = await buildEpub(book);
const fileName = `${collection.id}.epub`;
console.log(
	`Built ${fileName}: ${book.chapters.length} chapters, ${book.linked.length} linked articles, ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB`
);

if (command === 'build') {
	const out = values.out ?? `build/books/${fileName}`;
	await Bun.write(out, bytes);
	console.log(`Wrote ${out}`);
} else {
	await emailBook({ to: values.to!, fileName, bytes, title: book.title });
	console.log(`Sent to ${values.to}`);
}
