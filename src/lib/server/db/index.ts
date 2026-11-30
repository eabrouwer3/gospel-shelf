import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/** postgres.js connects on first query, so importing this during `vite build` needs no database. */
export const db = drizzle(postgres(process.env.DATABASE_URL ?? ''), { schema });
