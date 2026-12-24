import type { SqlDriver } from '../sqlDriver';
import type { AppSettings, ExamLanguage, FontScale, ThemePreference } from '../../types/domain';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  fontScale: 'md',
  preferredLanguage: 'bilingual',
  defaultMarkingCorrect: 1,
  defaultMarkingWrong: 0.25,
  defaultMaxFocusExits: 3,
  sampleSeeded: false,
};

export class SettingsRepository {
  constructor(private readonly driver: SqlDriver) {}

  async getAll(): Promise<AppSettings> {
    const rows = await this.driver.query<{ key: string; value: string }>(
      `SELECT key, value FROM app_settings`
    );
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const theme = (map.get('theme') as ThemePreference | undefined) ?? DEFAULT_SETTINGS.theme;
    const fontScale = (map.get('font_scale') as FontScale | undefined) ?? DEFAULT_SETTINGS.fontScale;
    const preferredLanguage =
      (map.get('preferred_language') as ExamLanguage | undefined) ??
      DEFAULT_SETTINGS.preferredLanguage;
    const defaultMarkingCorrect = Number.parseFloat(
      map.get('default_marking_correct') ?? String(DEFAULT_SETTINGS.defaultMarkingCorrect)
    );
    const defaultMarkingWrong = Number.parseFloat(
      map.get('default_marking_wrong') ?? String(DEFAULT_SETTINGS.defaultMarkingWrong)
    );
    const defaultMaxFocusExits = Number.parseInt(
      map.get('default_max_focus_exits') ?? String(DEFAULT_SETTINGS.defaultMaxFocusExits),
      10
    );
    const sampleSeeded = map.get('sample_seeded') === '1';

    return {
      theme: ['light', 'dark', 'system'].includes(theme) ? theme : 'light',
      fontScale: ['sm', 'md', 'lg', 'xl'].includes(fontScale) ? fontScale : 'md',
      preferredLanguage: ['bilingual', 'en', 'hi'].includes(preferredLanguage)
        ? preferredLanguage
        : 'bilingual',
      defaultMarkingCorrect: Number.isFinite(defaultMarkingCorrect) ? defaultMarkingCorrect : 1,
      defaultMarkingWrong: Number.isFinite(defaultMarkingWrong) ? defaultMarkingWrong : 0.25,
      defaultMaxFocusExits: Number.isFinite(defaultMaxFocusExits) ? defaultMaxFocusExits : 3,
      sampleSeeded,
    };
  }

  async get(key: string): Promise<string | null> {
    const rows = await this.driver.query<{ value: string }>(
      `SELECT value FROM app_settings WHERE key = ?`,
      [key]
    );
    return rows.length > 0 ? rows[0].value : null;
  }

  async set(key: string, value: string): Promise<void> {
    await this.driver.run(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value]
    );
    await this.driver.flush();
  }

  async updateMany(patch: Partial<AppSettings>): Promise<AppSettings> {
    const entries: Array<[string, string]> = [];
    if (patch.theme !== undefined) entries.push(['theme', patch.theme]);
    if (patch.fontScale !== undefined) entries.push(['font_scale', patch.fontScale]);
    if (patch.preferredLanguage !== undefined) {
      entries.push(['preferred_language', patch.preferredLanguage]);
    }
    if (patch.defaultMarkingCorrect !== undefined) {
      entries.push(['default_marking_correct', String(patch.defaultMarkingCorrect)]);
    }
    if (patch.defaultMarkingWrong !== undefined) {
      entries.push(['default_marking_wrong', String(patch.defaultMarkingWrong)]);
    }
    if (patch.defaultMaxFocusExits !== undefined) {
      entries.push(['default_max_focus_exits', String(patch.defaultMaxFocusExits)]);
    }
    if (patch.sampleSeeded !== undefined) {
      entries.push(['sample_seeded', patch.sampleSeeded ? '1' : '0']);
    }

    await this.driver.transaction(async () => {
      for (const [k, v] of entries) {
        await this.driver.run(
          `INSERT INTO app_settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [k, v]
        );
      }
    });

    return this.getAll();
  }
}
