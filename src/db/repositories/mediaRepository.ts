import type { SqlDriver } from '../sqlDriver';
import type { MediaAsset } from '../../types/domain';
import { createId } from '../../utils/id';

interface MediaRow {
  id: string;
  mime_type: string;
  data_base64: string;
  width: number;
  height: number;
  created_at: number;
}

export class MediaRepository {
  constructor(private readonly driver: SqlDriver) {}

  async saveDataUrl(dataUrl: string, width = 0, height = 0): Promise<string> {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    const mimeType = match ? match[1] : 'image/png';
    const dataBase64 = match ? match[2] : dataUrl;
    const id = createId('asset');
    await this.driver.run(
      `INSERT INTO media_assets (id, mime_type, data_base64, width, height, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, mimeType, dataBase64, width, height, Date.now()]
    );
    await this.driver.flush();
    return id;
  }

  async getById(id: string): Promise<MediaAsset | null> {
    const rows = await this.driver.query<MediaRow>(
      `SELECT id, mime_type, data_base64, width, height, created_at
       FROM media_assets WHERE id = ?`,
      [id]
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      mimeType: r.mime_type,
      dataBase64: r.data_base64,
      width: r.width,
      height: r.height,
      createdAt: r.created_at,
    };
  }

  async getManyAsDataUrls(ids: string[]): Promise<Map<string, string>> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    const map = new Map<string, string>();
    if (unique.length === 0) return map;

    const placeholders = unique.map(() => '?').join(', ');
    const rows = await this.driver.query<Pick<MediaRow, 'id' | 'mime_type' | 'data_base64'>>(
      `SELECT id, mime_type, data_base64 FROM media_assets WHERE id IN (${placeholders})`,
      unique
    );
    for (const r of rows) {
      map.set(r.id, `data:${r.mime_type};base64,${r.data_base64}`);
    }
    return map;
  }

  async pruneOrphans(): Promise<void> {
    await this.driver.run(
      `DELETE FROM media_assets
       WHERE id NOT IN (SELECT DISTINCT asset_id FROM questions WHERE asset_id IS NOT NULL)
         AND id NOT IN (SELECT DISTINCT asset_id FROM attempt_questions WHERE asset_id IS NOT NULL)`
    );
  }
}
