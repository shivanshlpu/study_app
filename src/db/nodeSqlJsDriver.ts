import type { SqlBatchStatement, SqlDriver } from './sqlDriver';

/**
 * In-memory sql.js driver used strictly for Vitest repository & migration tests in Node.
 */
export class SqlJsMemoryDriver implements SqlDriver {
  private db: import('sql.js').Database;
  private inTx = false;

  private constructor(db: import('sql.js').Database) {
    this.db = db;
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  static async create(): Promise<SqlJsMemoryDriver> {
    const initSqlJs = (await import('sql.js')).default;
    const SQL = await initSqlJs();
    return new SqlJsMemoryDriver(new SQL.Database());
  }

  async execute(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async executeSet(statements: SqlBatchStatement[]): Promise<void> {
    if (statements.length === 0) return;
    await this.transaction(async () => {
      for (const s of statements) {
        await this.run(s.statement, s.values ?? []);
      }
    });
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params as Array<number | string | Uint8Array | null>);
      stmt.step();
    } finally {
      stmt.free();
    }
    return { changes: this.db.getRowsModified() };
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows: T[] = [];
    try {
      stmt.bind(params as Array<number | string | Uint8Array | null>);
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTx) return fn();
    this.inTx = true;
    this.db.run('BEGIN TRANSACTION;');
    try {
      const result = await fn();
      this.db.run('COMMIT;');
      return result;
    } catch (err) {
      this.db.run('ROLLBACK;');
      throw err;
    } finally {
      this.inTx = false;
    }
  }

  async flush(): Promise<void> {
    // No-op in memory
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
