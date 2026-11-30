import { buildEpub } from '../src/lib/server/shelf/epub';
import { sampleBook } from '../src/lib/server/shelf/fixtures/sample-book';

const out = process.argv[2] ?? 'build/sample.epub';
await Bun.write(out, await buildEpub(sampleBook));
console.log(`Wrote ${out}`);
