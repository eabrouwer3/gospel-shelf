import {
	boolean,
	integer,
	jsonb,
	pgTable,
	serial,
	text,
	timestamp,
	unique
} from 'drizzle-orm/pg-core';
import type { DeliveryStatus } from '../../api';

export const user = pgTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	image: text('image'),
	createdAt: timestamp('created_at').notNull().defaultNow(),
	updatedAt: timestamp('updated_at').notNull().defaultNow()
});

export const session = pgTable('session', {
	id: text('id').primaryKey(),
	expiresAt: timestamp('expires_at').notNull(),
	token: text('token').notNull().unique(),
	createdAt: timestamp('created_at').notNull().defaultNow(),
	updatedAt: timestamp('updated_at').notNull().defaultNow(),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' })
});

export const account = pgTable('account', {
	id: text('id').primaryKey(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: timestamp('access_token_expires_at'),
	refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
	scope: text('scope'),
	password: text('password'),
	createdAt: timestamp('created_at').notNull().defaultNow(),
	updatedAt: timestamp('updated_at').notNull().defaultNow()
});

export const verification = pgTable('verification', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: timestamp('expires_at').notNull(),
	createdAt: timestamp('created_at').notNull().defaultNow(),
	updatedAt: timestamp('updated_at').notNull().defaultNow()
});

/** A send-to-device email address: Kindle (`@kindle.com`), PocketBook (`@pbsync.com`) or any other reader that accepts EPUB by email. */
export const device = pgTable('device', {
	id: serial('id').primaryKey(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	address: text('address').notNull(),
	testSentAt: timestamp('test_sent_at'),
	createdAt: timestamp('created_at').notNull().defaultNow()
});

/** One requested book: emailed to `deviceId`, or kept for download when `deviceId` is null. */
export const delivery = pgTable('delivery', {
	id: serial('id').primaryKey(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	deviceId: integer('device_id').references(() => device.id, { onDelete: 'set null' }),
	collectionId: text('collection_id').notNull(),
	params: jsonb('params').$type<Record<string, string>>().notNull().default({}),
	status: text('status').$type<DeliveryStatus>().notNull().default('queued'),
	title: text('title'),
	fileName: text('file_name'),
	error: text('error'),
	createdAt: timestamp('created_at').notNull().defaultNow(),
	finishedAt: timestamp('finished_at')
});

/** A personal access token for the browser extension; only its SHA-256 hash is stored. */
export const apiToken = pgTable('api_token', {
	id: serial('id').primaryKey(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	tokenHash: text('token_hash').notNull().unique(),
	createdAt: timestamp('created_at').notNull().defaultNow(),
	lastUsedAt: timestamp('last_used_at')
});

/** An RSS or Atom feed whose new items are delivered once a day as one book. */
export const subscription = pgTable(
	'subscription',
	{
		id: serial('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		/** Null keeps each digest for download. */
		deviceId: integer('device_id').references(() => device.id, { onDelete: 'set null' }),
		feedUrl: text('feed_url').notNull(),
		title: text('title').notNull(),
		/** Ids of items already delivered (or present when subscribing), newest last. */
		seen: jsonb('seen').$type<string[]>().notNull().default([]),
		checkedAt: timestamp('checked_at').notNull().defaultNow(),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(table) => [unique().on(table.userId, table.feedUrl)]
);
