import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('member'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const diplomaSqlRecords = pgTable('diploma_sql_records', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const platformRecords = pgTable(
  'platform_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    collectionName: text('collection_name').notNull(),
    docId: text('doc_id').notNull(),
    title: text('title'),
    stage: text('stage'),
    grade: text('grade'),
    subject: text('subject'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('platform_records_collection_doc_uidx').on(
      table.collectionName,
      table.docId
    ),
    index('platform_records_collection_idx').on(table.collectionName),
  ]
);

export const platformSyncSnapshots = pgTable('platform_sync_snapshots', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  recordCount: integer('record_count').notNull().default(0),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  records: many(diplomaSqlRecords),
  platformRecords: many(platformRecords),
  syncSnapshots: many(platformSyncSnapshots),
}));

export const diplomaSqlRecordsRelations = relations(diplomaSqlRecords, ({ one }) => ({
  author: one(users, {
    fields: [diplomaSqlRecords.userId],
    references: [users.id],
  }),
}));

export const platformRecordsRelations = relations(platformRecords, ({ one }) => ({
  owner: one(users, {
    fields: [platformRecords.userId],
    references: [users.id],
  }),
}));

export const platformSyncSnapshotsRelations = relations(platformSyncSnapshots, ({ one }) => ({
  owner: one(users, {
    fields: [platformSyncSnapshots.userId],
    references: [users.id],
  }),
}));
