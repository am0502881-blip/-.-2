import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { diplomaSqlRecords, users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Failed to upsert SQL user:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function getSqlRecordsForUser(uid: string) {
  try {
    return await db
      .select({
        id: diplomaSqlRecords.id,
        category: diplomaSqlRecords.category,
        title: diplomaSqlRecords.title,
        details: diplomaSqlRecords.details,
        createdAt: diplomaSqlRecords.createdAt,
      })
      .from(diplomaSqlRecords)
      .innerJoin(users, eq(diplomaSqlRecords.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(diplomaSqlRecords.createdAt))
      .limit(100);
  } catch (error) {
    console.error('Failed to query SQL records for user:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createSqlRecordForUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  category: string;
  title: string;
  details?: string | null;
}) {
  try {
    const userRecord = await getOrCreateUser(params.uid, params.email, params.displayName);
    const inserted = await db
      .insert(diplomaSqlRecords)
      .values({
        userId: userRecord.id,
        category: params.category.trim().slice(0, 80),
        title: params.title.trim().slice(0, 200),
        details: params.details ? params.details.trim().slice(0, 2000) : null,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to insert SQL record:', error);
    throw new Error('Database write failed. Please try again later.', { cause: error });
  }
}
