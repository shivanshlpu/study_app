import type { SqlDriver } from '../sqlDriver';

export interface BackupPayloadV1 {
  format: 'revisionnote-backup' | 'examvault-backup';
  version: 1;
  exportedAt: number;
  tables: {
    exams: Array<Record<string, unknown>>;
    exam_sections: Array<Record<string, unknown>>;
    media_assets: Array<Record<string, unknown>>;
    questions: Array<Record<string, unknown>>;
    attempts: Array<Record<string, unknown>>;
    attempt_questions: Array<Record<string, unknown>>;
    attempt_answers: Array<Record<string, unknown>>;
    focus_events: Array<Record<string, unknown>>;
    app_settings: Array<Record<string, unknown>>;
  };
}

export class BackupRepository {
  constructor(private readonly driver: SqlDriver) {}

  async exportBackup(): Promise<BackupPayloadV1> {
    const [
      exams,
      exam_sections,
      media_assets,
      questions,
      attempts,
      attempt_questions,
      attempt_answers,
      focus_events,
      app_settings,
    ] = await Promise.all([
      this.driver.query(`SELECT * FROM exams`),
      this.driver.query(`SELECT * FROM exam_sections`),
      this.driver.query(`SELECT * FROM media_assets`),
      this.driver.query(`SELECT * FROM questions`),
      this.driver.query(`SELECT * FROM attempts`),
      this.driver.query(`SELECT * FROM attempt_questions`),
      this.driver.query(`SELECT * FROM attempt_answers`),
      this.driver.query(`SELECT * FROM focus_events`),
      this.driver.query(`SELECT * FROM app_settings`),
    ]);

    return {
      format: 'revisionnote-backup',
      version: 1,
      exportedAt: Date.now(),
      tables: {
        exams,
        exam_sections,
        media_assets,
        questions,
        attempts,
        attempt_questions,
        attempt_answers,
        focus_events,
        app_settings,
      },
    };
  }

  validateBackup(raw: unknown): BackupPayloadV1 {
    if (!raw || typeof raw !== 'object') {
      throw new Error('This file is not a valid Revision Note backup.');
    }
    const obj = raw as Record<string, unknown>;
    if (
      (obj.format !== 'revisionnote-backup' && obj.format !== 'examvault-backup') ||
      obj.version !== 1 ||
      !obj.tables ||
      typeof obj.tables !== 'object'
    ) {
      throw new Error('Unrecognized backup format or version. Please choose a Revision Note backup JSON file.');
    }
    const t = obj.tables as Record<string, unknown>;
    const requiredArrays = [
      'exams',
      'exam_sections',
      'media_assets',
      'questions',
      'attempts',
      'attempt_questions',
      'attempt_answers',
      'focus_events',
      'app_settings',
    ];
    for (const key of requiredArrays) {
      if (!Array.isArray(t[key])) {
        throw new Error(`Backup file is missing or has invalid "${key}" records.`);
      }
    }
    return obj as unknown as BackupPayloadV1;
  }

  async importBackup(payload: BackupPayloadV1, mode: 'replace' | 'merge'): Promise<{ examsCount: number; attemptsCount: number }> {
    const validated = this.validateBackup(payload);
    const { tables } = validated;

    await this.driver.transaction(async () => {
      if (mode === 'replace') {
        await this.driver.run(`DELETE FROM focus_events`);
        await this.driver.run(`DELETE FROM attempt_answers`);
        await this.driver.run(`DELETE FROM attempt_questions`);
        await this.driver.run(`DELETE FROM attempts`);
        await this.driver.run(`DELETE FROM questions`);
        await this.driver.run(`DELETE FROM exam_sections`);
        await this.driver.run(`DELETE FROM exams`);
        await this.driver.run(`DELETE FROM media_assets`);
        await this.driver.run(`DELETE FROM app_settings WHERE key != 'schema_version'`);
      }

      const conflictClause = mode === 'replace' ? 'OR REPLACE' : 'OR IGNORE';

      for (const r of tables.media_assets) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO media_assets (id, mime_type, data_base64, width, height, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [r.id, r.mime_type, r.data_base64, r.width ?? 0, r.height ?? 0, r.created_at ?? Date.now()]
        );
      }

      for (const r of tables.exams) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO exams (
            id, title, description, source_type, source_filename,
            default_marking_correct, default_marking_wrong, default_time_limit_sec,
            subject, language_tag, is_sample, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.id,
            r.title,
            r.description ?? null,
            r.source_type ?? 'paste',
            r.source_filename ?? null,
            r.default_marking_correct ?? 1,
            r.default_marking_wrong ?? 0.25,
            r.default_time_limit_sec ?? null,
            r.subject ?? null,
            r.language_tag ?? null,
            r.is_sample ?? 0,
            r.created_at ?? Date.now(),
            r.updated_at ?? Date.now(),
          ]
        );
      }

      for (const r of tables.exam_sections) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO exam_sections (id, exam_id, title, sort_order, time_limit_sec)
           VALUES (?, ?, ?, ?, ?)`,
          [r.id, r.exam_id, r.title, r.sort_order ?? 0, r.time_limit_sec ?? null]
        );
      }

      for (const r of tables.questions) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO questions (
            id, exam_id, section_id, sort_order, question_text, options_json,
            correct_option_id, explanation, topic, asset_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.id,
            r.exam_id,
            r.section_id ?? null,
            r.sort_order ?? 0,
            r.question_text,
            r.options_json,
            r.correct_option_id ?? null,
            r.explanation ?? null,
            r.topic ?? null,
            r.asset_id ?? null,
            r.created_at ?? Date.now(),
            r.updated_at ?? Date.now(),
          ]
        );
      }

      for (const r of tables.attempts) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO attempts (
            id, exam_id, exam_title_snapshot, mode, instant_feedback,
            shuffle_questions, shuffle_options, marks_correct, marks_wrong,
            timing_mode, total_time_limit_sec, language, section_timer_state_json,
            current_section_index, max_focus_exits, status, started_at,
            last_active_at, ended_at, elapsed_paused_ms, pause_started_at,
            current_question_index, active_question_id, question_entered_at,
            focus_exit_count, score, max_score, negative_marks_lost,
            correct_count, wrong_count, skipped_count, accuracy_pct,
            total_duration_ms, parent_attempt_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.id,
            r.exam_id ?? null,
            r.exam_title_snapshot,
            r.mode,
            r.instant_feedback ?? 0,
            r.shuffle_questions ?? 0,
            r.shuffle_options ?? 0,
            r.marks_correct ?? 1,
            r.marks_wrong ?? 0.25,
            r.timing_mode ?? 'total',
            r.total_time_limit_sec ?? null,
            r.language ?? 'bilingual',
            r.section_timer_state_json ?? null,
            r.current_section_index ?? 0,
            r.max_focus_exits ?? null,
            r.status,
            r.started_at,
            r.last_active_at,
            r.ended_at ?? null,
            r.elapsed_paused_ms ?? 0,
            r.pause_started_at ?? null,
            r.current_question_index ?? 0,
            r.active_question_id ?? null,
            r.question_entered_at ?? null,
            r.focus_exit_count ?? 0,
            r.score ?? null,
            r.max_score ?? null,
            r.negative_marks_lost ?? null,
            r.correct_count ?? null,
            r.wrong_count ?? null,
            r.skipped_count ?? null,
            r.accuracy_pct ?? null,
            r.total_duration_ms ?? null,
            r.parent_attempt_id ?? null,
          ]
        );
      }

      for (const r of tables.attempt_questions) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO attempt_questions (
            id, attempt_id, source_question_id, order_index, section_id,
            section_title, topic, question_text, options_json, correct_option_id,
            explanation, asset_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.id,
            r.attempt_id,
            r.source_question_id ?? null,
            r.order_index ?? 0,
            r.section_id ?? null,
            r.section_title ?? null,
            r.topic ?? null,
            r.question_text,
            r.options_json,
            r.correct_option_id,
            r.explanation ?? null,
            r.asset_id ?? null,
          ]
        );
      }

      for (const r of tables.attempt_answers) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO attempt_answers (
            attempt_id, attempt_question_id, selected_option_id,
            is_marked_for_review, is_visited, is_locked, time_spent_ms, answered_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.attempt_id,
            r.attempt_question_id,
            r.selected_option_id ?? null,
            r.is_marked_for_review ?? 0,
            r.is_visited ?? 0,
            r.is_locked ?? 0,
            r.time_spent_ms ?? 0,
            r.answered_at ?? null,
          ]
        );
      }

      for (const r of tables.focus_events) {
        await this.driver.run(
          `INSERT ${conflictClause} INTO focus_events (id, attempt_id, event_type, occurred_at, duration_away_ms)
           VALUES (?, ?, ?, ?, ?)`,
          [r.id, r.attempt_id, r.event_type, r.occurred_at, r.duration_away_ms ?? null]
        );
      }

      for (const r of tables.app_settings) {
        if (r.key === 'schema_version') continue;
        await this.driver.run(
          `INSERT ${conflictClause} INTO app_settings (key, value) VALUES (?, ?)`,
          [r.key, String(r.value)]
        );
      }
    });

    await this.driver.flush();
    return {
      examsCount: tables.exams.length,
      attemptsCount: tables.attempts.length,
    };
  }
}
