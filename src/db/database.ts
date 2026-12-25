import { CapacitorSqliteDriver, type SqlDriver } from './sqlDriver';
import { runMigrations } from './migrations';
import { ExamRepository } from './repositories/examRepository';
import { AttemptRepository } from './repositories/attemptRepository';
import { MediaRepository } from './repositories/mediaRepository';
import { SettingsRepository } from './repositories/settingsRepository';
import { DashboardRepository } from './repositories/dashboardRepository';
import { BackupRepository } from './repositories/backupRepository';
import { seedSampleExamIfNeeded } from '../services/sampleExam';

export interface AppDatabase {
  driver: SqlDriver;
  exams: ExamRepository;
  attempts: AttemptRepository;
  media: MediaRepository;
  settings: SettingsRepository;
  dashboard: DashboardRepository;
  backup: BackupRepository;
}

let dbPromise: Promise<AppDatabase> | null = null;

export function createRepositories(driver: SqlDriver): AppDatabase {
  return {
    driver,
    exams: new ExamRepository(driver),
    attempts: new AttemptRepository(driver),
    media: new MediaRepository(driver),
    settings: new SettingsRepository(driver),
    dashboard: new DashboardRepository(driver),
    backup: new BackupRepository(driver),
  };
}

export async function getDatabase(): Promise<AppDatabase> {
  if (!dbPromise) {
    let driver: CapacitorSqliteDriver | null = null;
    dbPromise = (async () => {
      driver = new CapacitorSqliteDriver();
      await driver.init();
      await runMigrations(driver);
      const repos = createRepositories(driver);
      await seedSampleExamIfNeeded(repos.exams, repos.settings);
      return repos;
    })().catch(async (err) => {
      if (driver) {
        await driver.close().catch(() => {});
      }
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}
