import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite } from '@capacitor-community/sqlite';

export interface SqlDriver {
  execute(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  flush(): Promise<void>;
  close(): Promise<void>;
}

const DB_NAME = 'examvault_db';

/**
 * Production & browser driver backed by @capacitor-community/sqlite
 * (native SQLite on Android, jeep-sqlite + IndexedDB WASM on web).
 */
export class CapacitorSqliteDriver implements SqlDriver {
  private readonly isWeb = Capacitor.getPlatform() === 'web';
  private inTx = false;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;

    if (this.isWeb) {
      const { defineCustomElements } = await import('jeep-sqlite/loader');
      defineCustomElements(window);
      if (!document.querySelector('jeep-sqlite')) {
        const el = document.createElement('jeep-sqlite');
        el.setAttribute('autoSave', 'true');
        el.setAttribute('wasmPath', '/assets');
        document.body.appendChild(el);
      }
      await customElements.whenDefined('jeep-sqlite');
      await CapacitorSQLite.initWebStore();
    }

    const consistency = await CapacitorSQLite.checkConnectionsConsistency({
      dbNames: [DB_NAME],
      openModes: ['RW'],
    });
    if (!consistency.result) {
      try {
        await CapacitorSQLite.createConnection({
          database: DB_NAME,
          version: 1,
          encrypted: false,
          mode: 'no-encryption',
          readonly: false,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!/already exists/i.test(msg)) {
          throw err;
        }
      }
    }

    const dbOpen = await CapacitorSQLite.isDBOpen({ database: DB_NAME });
    if (!dbOpen.result) {
      await CapacitorSQLite.open({ database: DB_NAME });
    }

    // Enable foreign keys per connection
    await CapacitorSQLite.execute({
      database: DB_NAME,
      statements: 'PRAGMA foreign_keys = ON;',
      transaction: false,
    });

    this.initialized = true;
  }

  async execute(sql: string): Promise<void> {
    await CapacitorSQLite.execute({
      database: DB_NAME,
      statements: sql,
      transaction: false,
    });
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const res = await CapacitorSQLite.run({
      database: DB_NAME,
      statement: sql,
      values: params,
      transaction: !this.inTx,
    });
    return { changes: res.changes?.changes ?? 0 };
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await CapacitorSQLite.query({
      database: DB_NAME,
      statement: sql,
      values: params,
    });
    return (res.values ?? []) as T[];
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTx) {
      return fn();
    }
    this.inTx = true;
    await CapacitorSQLite.beginTransaction({ database: DB_NAME });
    try {
      const result = await fn();
      await CapacitorSQLite.commitTransaction({ database: DB_NAME });
      if (this.isWeb) {
        await CapacitorSQLite.saveToStore({ database: DB_NAME });
      }
      return result;
    } catch (err) {
      try {
        await CapacitorSQLite.rollbackTransaction({ database: DB_NAME });
      } catch {
        // Ignore rollback errors if transaction already closed
      }
      throw err;
    } finally {
      this.inTx = false;
    }
  }

  async flush(): Promise<void> {
    if (this.isWeb && this.initialized) {
      await CapacitorSQLite.saveToStore({ database: DB_NAME });
    }
  }

  async close(): Promise<void> {
    if (!this.initialized) return;
    await this.flush();
    await CapacitorSQLite.closeConnection({ database: DB_NAME });
    this.initialized = false;
  }
}
