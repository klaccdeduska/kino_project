import { ConflictException } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2';
import type { Pool, PoolConnection } from 'mysql2/promise';

export async function withScheduleTransaction<T>(
  pool: Pool,
  run: (connection: PoolConnection) => Promise<T>,
) {
  const connection = await pool.getConnection();
  let locked = false;
  try {
    const [[lock]] = await connection.query<RowDataPacket[]>(
      "SELECT GET_LOCK(CONCAT(DATABASE(), ':demo-sessions'), 10) AS acquired",
    );
    locked = Number(lock.acquired) === 1;
    if (!locked) throw new ConflictException('The schedule is being updated');
    await connection.beginTransaction();
    const result = await run(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    try {
      if (locked) await connection.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':demo-sessions'))");
      connection.release();
    } catch {
      connection.destroy();
    }
  }
}
