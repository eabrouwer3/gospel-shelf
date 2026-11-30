import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { db } from '../src/lib/server/db';

await migrate(db, { migrationsFolder: 'drizzle' });
console.log('Migrations applied');
process.exit(0);
