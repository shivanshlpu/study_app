import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { BackupPayloadV1 } from '../db/repositories/backupRepository';

export async function exportBackupToFile(payload: BackupPayloadV1): Promise<{ filename: string; shared: boolean }> {
  const dateStamp = new Date(payload.exportedAt).toISOString().slice(0, 10);
  const filename = `revision-note-backup-${dateStamp}.json`;
  const jsonText = JSON.stringify(payload, null, 2);

  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: filename,
      data: jsonText,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: 'Revision Note Backup',
      text: 'Offline study notes and practice exam backup file. Keep this safe in case you uninstall or switch phones.',
      url: written.uri,
      dialogTitle: 'Save or share Revision Note backup',
    });
    return { filename, shared: true };
  }

  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return { filename, shared: false };
}
