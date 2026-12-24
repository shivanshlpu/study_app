import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  Languages,
  Moon,
  RotateCcw,
  Shield,
  Sun,
  Type,
  Upload,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { ExamLanguage, FontScale, ThemePreference } from '../types/domain';
import { PageHeader } from '../components/layout/PageHeader';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LanguageSelector } from '../components/common/LanguageSelector';
import { exportBackupToFile } from '../services/backupFile';
import { seedSampleExamIfNeeded } from '../services/sampleExam';
import type { BackupPayloadV1 } from '../db/repositories/backupRepository';

export const SettingsScreen: React.FC = () => {
  const { db, settings, updateSettings, refreshPendingAttempt } = useApp();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingImportPayload, setPendingImportPayload] = useState<BackupPayloadV1 | null>(null);

  const handleExportBackup = async () => {
    if (!db) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = await db.backup.exportBackup();
      const res = await exportBackupToFile(payload);
      setStatusMsg(
        res.shared
          ? `Backup prepared and shared (${res.filename}).`
          : `Backup downloaded (${res.filename}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to export backup.');
    }
  };

  const handleSelectBackupFile = async (file: File | null) => {
    if (!db || !file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = db.backup.validateBackup(parsed);
      setPendingImportPayload(validated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'This backup file could not be parsed. Please select a valid Revision Note JSON backup.'
      );
    }
  };

  const applyBackupImport = async (mode: 'replace' | 'merge') => {
    if (!db || !pendingImportPayload) return;
    try {
      const res = await db.backup.importBackup(pendingImportPayload, mode);
      const reloadedSettings = await db.settings.getAll();
      await updateSettings(reloadedSettings);
      await refreshPendingAttempt();
      setPendingImportPayload(null);
      setStatusMsg(
        `Backup restored (${res.examsCount} exams, ${res.attemptsCount} attempts).`
      );
    } catch (err) {
      setPendingImportPayload(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to restore backup.');
    }
  };

  const handleRestoreSample = async () => {
    if (!db) return;
    await seedSampleExamIfNeeded(db.exams, db.settings, true);
    setStatusMsg('Preloaded topic banks and sample exam restored to Library.');
  };

  return (
    <div className="pb-24 md:pb-12">
      <PageHeader
        title="Settings"
        subtitle="Appearance, language & offline backup"
        maxWidthClass="max-w-3xl"
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-3.5 text-sm text-emerald-800 dark:text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-3.5 text-sm text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Theme */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm inline-flex items-center gap-2">
            {settings.theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[var(--accent)]" />
            ) : (
              <Sun className="w-4 h-4 text-[var(--accent)]" />
            )}
            Theme
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(['light', 'dark', 'system'] as ThemePreference[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => void updateSettings({ theme: t })}
                className={`min-h-12 rounded-xl border text-xs font-semibold capitalize ${
                  settings.theme === t
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </section>

        {/* Exam Display Language */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm inline-flex items-center gap-2">
            <Languages className="w-4 h-4 text-[var(--accent)]" />
            Default Exam Language
          </h2>
          <LanguageSelector
            value={settings.preferredLanguage}
            onChange={(lang: ExamLanguage) => void updateSettings({ preferredLanguage: lang })}
          />
          <p className="text-xs text-[var(--text-secondary)]">
            Bilingual papers show your chosen medium cleanly (English, Hindi, or Both). Hindi-only or English-only sets keep their original text intact.
          </p>
        </section>

        {/* Adjustable Text Size */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm inline-flex items-center gap-2">
            <Type className="w-4 h-4 text-[var(--accent)]" />
            Test Text Size
          </h2>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { id: 'sm', label: 'Small' },
                { id: 'md', label: 'Medium' },
                { id: 'lg', label: 'Large' },
                { id: 'xl', label: 'XL' },
              ] as Array<{ id: FontScale; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateSettings({ fontScale: opt.id })}
                className={`min-h-12 rounded-xl border text-xs font-semibold ${
                  settings.fontScale === opt.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="question-prose rounded-xl bg-[var(--bg-subtle)]/70 p-3">
            Sample question preview: What is the SI unit of force?
          </p>
        </section>

        {/* Backup & Restore */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm">Backup & Restore</h2>
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              All exams, diagrams, and test history are stored strictly on this device with no cloud account.{' '}
              <strong>Uninstalling the app deletes your data unless you have a backup file.</strong>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleExportBackup()}
              className="min-h-12 px-4 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Export Backup File
            </button>

            <label className="min-h-12 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4 text-[var(--accent)]" />
              Import Backup File
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleSelectBackupFile(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </section>

        {/* Sample Exam & Focus Monitoring Note */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <button
            type="button"
            onClick={() => void handleRestoreSample()}
            className="w-full min-h-12 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-semibold text-sm inline-flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4 text-[var(--accent)]" />
            Restore Built-in Topic Banks & Sample
          </button>

          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-subtle)]">
            <Shield className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent)]" />
            <p>
              <strong>About Focus Monitoring:</strong> Exam mode uses full screen, keeps your screen awake, blocks screenshots where Android permits, and tracks app switches. Focus monitoring encourages honest self-proctoring and cannot stop someone from using a second device.
            </p>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingImportPayload)}
        title="Restore Backup"
        message={
          pendingImportPayload
            ? `Found ${pendingImportPayload.tables.exams.length} exams and ${pendingImportPayload.tables.attempts.length} attempts in this backup.\n\nChoose "Replace All Data" to restore cleanly, or tap Cancel to abort.`
            : ''
        }
        confirmLabel="Replace All Data"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => void applyBackupImport('replace')}
        onCancel={() => setPendingImportPayload(null)}
      >
        <button
          type="button"
          onClick={() => void applyBackupImport('merge')}
          className="w-full min-h-12 px-4 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-sm"
        >
          Merge (Keep Existing + Add Missing)
        </button>
      </ConfirmDialog>
    </div>
  );
};
