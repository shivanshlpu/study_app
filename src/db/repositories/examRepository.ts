import type { SqlBatchStatement, SqlDriver } from '../sqlDriver';
import type {
  Exam,
  ExamLanguageTag,
  ExamSection,
  ExamSummary,
  ExamWithDetails,
  OptionItem,
  ParsedDraftQuestion,
  Question,
  SourceType,
} from '../../types/domain';
import { createId } from '../../utils/id';
import { MediaRepository } from './mediaRepository';

interface ExamRow {
  id: string;
  title: string;
  description: string | null;
  source_type: SourceType;
  source_filename: string | null;
  default_marking_correct: number;
  default_marking_wrong: number;
  default_time_limit_sec: number | null;
  subject: string | null;
  language_tag: ExamLanguageTag | null;
  is_sample: number;
  created_at: number;
  updated_at: number;
}

interface SectionRow {
  id: string;
  exam_id: string;
  title: string;
  sort_order: number;
  time_limit_sec: number | null;
}

interface QuestionRow {
  id: string;
  exam_id: string;
  section_id: string | null;
  sort_order: number;
  question_text: string;
  options_json: string;
  correct_option_id: string | null;
  explanation: string | null;
  topic: string | null;
  asset_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface SaveImportedExamInput {
  existingExamId?: string;
  forcedExamId?: string;
  title: string;
  description?: string | null;
  sourceType: SourceType;
  sourceFilename?: string | null;
  defaultMarkingCorrect?: number;
  defaultMarkingWrong?: number;
  defaultTimeLimitSec?: number | null;
  subject?: string | null;
  languageTag?: ExamLanguageTag | null;
  isSample?: boolean;
  draftQuestions: ParsedDraftQuestion[];
}

function mapExam(row: ExamRow): Exam {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    sourceType: row.source_type,
    sourceFilename: row.source_filename,
    defaultMarkingCorrect: row.default_marking_correct,
    defaultMarkingWrong: row.default_marking_wrong,
    defaultTimeLimitSec: row.default_time_limit_sec,
    subject: row.subject ?? null,
    languageTag: row.language_tag ?? null,
    isSample: row.is_sample === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSection(row: SectionRow): ExamSection {
  return {
    id: row.id,
    examId: row.exam_id,
    title: row.title,
    sortOrder: row.sort_order,
    timeLimitSec: row.time_limit_sec,
  };
}

function mapQuestion(row: QuestionRow): Question {
  let options: OptionItem[] = [];
  try {
    options = JSON.parse(row.options_json) as OptionItem[];
  } catch {
    options = [];
  }
  return {
    id: row.id,
    examId: row.exam_id,
    sectionId: row.section_id,
    sortOrder: row.sort_order,
    questionText: row.question_text,
    options,
    correctOptionId: row.correct_option_id,
    explanation: row.explanation,
    topic: row.topic,
    assetId: row.asset_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ExamRepository {
  private readonly mediaRepo: MediaRepository;

  constructor(private readonly driver: SqlDriver) {
    this.mediaRepo = new MediaRepository(driver);
  }

  async listExamIds(): Promise<Set<string>> {
    const rows = await this.driver.query<{ id: string }>(`SELECT id FROM exams`);
    return new Set(rows.map((r) => r.id));
  }

  async listExamSummaries(): Promise<ExamSummary[]> {
    const examRows = await this.driver.query<ExamRow>(
      `SELECT * FROM exams ORDER BY updated_at DESC`
    );
    if (examRows.length === 0) return [];

    // Aggregate question counts & completeness in SQL to avoid transferring/parsing options_json for 4,000+ rows
    const countRows = await this.driver.query<{
      exam_id: string;
      q_count: number;
      inc_count: number;
    }>(
      `SELECT exam_id,
              COUNT(*) AS q_count,
              SUM(CASE WHEN correct_option_id IS NULL OR options_json NOT LIKE '%"id":%"id":%' THEN 1 ELSE 0 END) AS inc_count
       FROM questions
       GROUP BY exam_id`
    );

    const topicRows = await this.driver.query<{
      exam_id: string;
      topic: string | null;
      section_id: string | null;
    }>(`SELECT DISTINCT exam_id, topic, section_id FROM questions`);

    const sectionRows = await this.driver.query<{ exam_id: string; id: string; title: string }>(
      `SELECT exam_id, id, title FROM exam_sections`
    );

    const sectionMap = new Map<string, string>();
    const sectionCountMap = new Map<string, number>();
    for (const s of sectionRows) {
      sectionMap.set(s.id, s.title);
      sectionCountMap.set(s.exam_id, (sectionCountMap.get(s.exam_id) ?? 0) + 1);
    }

    const qStats = new Map<string, { count: number; incomplete: number }>();
    for (const row of countRows) {
      qStats.set(row.exam_id, {
        count: Number(row.q_count) || 0,
        incomplete: Number(row.inc_count) || 0,
      });
    }

    const topicsByExam = new Map<string, Set<string>>();
    for (const q of topicRows) {
      const topicName =
        q.topic?.trim() || (q.section_id ? sectionMap.get(q.section_id)?.trim() : '') || '';
      if (!topicName) continue;
      let set = topicsByExam.get(q.exam_id);
      if (!set) {
        set = new Set<string>();
        topicsByExam.set(q.exam_id, set);
      }
      set.add(topicName);
    }

    return examRows.map((row) => {
      const stats = qStats.get(row.id);
      const topicsSet = topicsByExam.get(row.id);
      return {
        ...mapExam(row),
        questionCount: stats?.count ?? 0,
        incompleteCount: stats?.incomplete ?? 0,
        topics: topicsSet ? Array.from(topicsSet) : [],
        sectionCount: sectionCountMap.get(row.id) ?? 0,
      };
    });
  }

  async getExamWithDetails(examId: string): Promise<ExamWithDetails | null> {
    const examRows = await this.driver.query<ExamRow>(
      `SELECT * FROM exams WHERE id = ?`,
      [examId]
    );
    if (examRows.length === 0) return null;

    const sectionRows = await this.driver.query<SectionRow>(
      `SELECT * FROM exam_sections WHERE exam_id = ? ORDER BY sort_order ASC`,
      [examId]
    );
    const questionRows = await this.driver.query<QuestionRow>(
      `SELECT * FROM questions WHERE exam_id = ? ORDER BY sort_order ASC`,
      [examId]
    );

    return {
      exam: mapExam(examRows[0]),
      sections: sectionRows.map(mapSection),
      questions: questionRows.map(mapQuestion),
    };
  }

  async saveImportedExam(input: SaveImportedExamInput): Promise<string> {
    const ids = await this.saveImportedBatch([input]);
    return ids[0];
  }

  async saveImportedBatch(inputs: SaveImportedExamInput[]): Promise<string[]> {
    if (inputs.length === 0) return [];
    const now = Date.now();
    const assetIdsByExamAndTempId = new Map<number, Map<string, string>>();

    let hasNewAssets = false;
    for (let idx = 0; idx < inputs.length; idx += 1) {
      const map = new Map<string, string>();
      for (const dq of inputs[idx].draftQuestions) {
        if (dq.assetDataUrl) {
          const assetId = await this.mediaRepo.saveDataUrl(dq.assetDataUrl);
          map.set(dq.tempId, assetId);
          hasNewAssets = true;
        }
      }
      assetIdsByExamAndTempId.set(idx, map);
    }

    const needsExistingLookup = inputs.some(
      (inp) => Boolean(inp.existingExamId || inp.forcedExamId)
    );
    const existingIds = needsExistingLookup ? await this.listExamIds() : new Set<string>();

    const resultIds: string[] = [];
    const statements: SqlBatchStatement[] = [];
    let replacedExisting = false;

    for (let idx = 0; idx < inputs.length; idx += 1) {
      const input = inputs[idx];
      const examId = input.existingExamId ?? input.forcedExamId ?? createId('exam');
      resultIds.push(examId);

      const exists = existingIds.has(examId);
      const itemTime = now - (inputs.length - 1 - idx);

      if (exists) {
        replacedExisting = true;
        statements.push({
          statement: `UPDATE exams
             SET title = ?, description = ?, default_marking_correct = ?, default_marking_wrong = ?,
                 default_time_limit_sec = ?, subject = ?, language_tag = ?, updated_at = ?
             WHERE id = ?`,
          values: [
            input.title.trim() || 'Untitled Exam',
            input.description ?? null,
            input.defaultMarkingCorrect ?? 1,
            input.defaultMarkingWrong ?? 0.25,
            input.defaultTimeLimitSec ?? null,
            input.subject ?? null,
            input.languageTag ?? null,
            itemTime,
            examId,
          ],
        });
        statements.push({
          statement: `DELETE FROM questions WHERE exam_id = ?`,
          values: [examId],
        });
        statements.push({
          statement: `DELETE FROM exam_sections WHERE exam_id = ?`,
          values: [examId],
        });
      } else {
        statements.push({
          statement: `INSERT INTO exams (
              id, title, description, source_type, source_filename,
              default_marking_correct, default_marking_wrong, default_time_limit_sec,
              subject, language_tag, is_sample, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values: [
            examId,
            input.title.trim() || 'Untitled Exam',
            input.description ?? null,
            input.sourceType,
            input.sourceFilename ?? null,
            input.defaultMarkingCorrect ?? 1,
            input.defaultMarkingWrong ?? 0.25,
            input.defaultTimeLimitSec ?? null,
            input.subject ?? null,
            input.languageTag ?? null,
            input.isSample ? 1 : 0,
            itemTime,
            itemTime,
          ],
        });
      }

      const sectionIdByTitle = new Map<string, string>();
      let sectionOrder = 0;
      for (const dq of input.draftQuestions) {
        const title = dq.sectionTitle?.trim();
        if (title && !sectionIdByTitle.has(title)) {
          const secId = createId('sec');
          sectionIdByTitle.set(title, secId);
          statements.push({
            statement: `INSERT INTO exam_sections (id, exam_id, title, sort_order, time_limit_sec)
               VALUES (?, ?, ?, ?, ?)`,
            values: [secId, examId, title, sectionOrder++, null],
          });
        }
      }

      const assetMap = assetIdsByExamAndTempId.get(idx);
      for (let i = 0; i < input.draftQuestions.length; i += 1) {
        const dq = input.draftQuestions[i];
        const sectionTitle = dq.sectionTitle?.trim() || null;
        const sectionId = sectionTitle ? (sectionIdByTitle.get(sectionTitle) ?? null) : null;
        const assetId = assetMap?.get(dq.tempId) ?? null;
        statements.push({
          statement: `INSERT INTO questions (
              id, exam_id, section_id, sort_order, question_text, options_json,
              correct_option_id, explanation, topic, asset_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values: [
            createId('q'),
            examId,
            sectionId,
            i,
            dq.questionText.trim(),
            JSON.stringify(dq.options),
            dq.correctOptionId,
            dq.explanation?.trim() || null,
            dq.topic?.trim() || null,
            assetId,
            itemTime,
            itemTime,
          ],
        });
      }
    }

    const CHUNK_SIZE = 250;
    await this.driver.transaction(async () => {
      if (this.driver.executeSet) {
        for (let start = 0; start < statements.length; start += CHUNK_SIZE) {
          await this.driver.executeSet(statements.slice(start, start + CHUNK_SIZE));
        }
      } else {
        for (const s of statements) {
          await this.driver.run(s.statement, s.values ?? []);
        }
      }
    });

    if (replacedExisting || hasNewAssets) {
      await this.mediaRepo.pruneOrphans();
    }
    await this.driver.flush();
    return resultIds;
  }

  async updateQuestion(question: Question): Promise<void> {
    const now = Date.now();
    await this.driver.transaction(async () => {
      await this.driver.run(
        `UPDATE questions
         SET question_text = ?, options_json = ?, correct_option_id = ?,
             explanation = ?, topic = ?, asset_id = ?, updated_at = ?
         WHERE id = ?`,
        [
          question.questionText.trim(),
          JSON.stringify(question.options),
          question.correctOptionId,
          question.explanation?.trim() || null,
          question.topic?.trim() || null,
          question.assetId,
          now,
          question.id,
        ]
      );
      await this.driver.run(`UPDATE exams SET updated_at = ? WHERE id = ?`, [
        now,
        question.examId,
      ]);
    });
    await this.driver.flush();
  }

  async applyCorrectAnswers(
    examId: string,
    updates: Array<{ questionId: string; correctOptionId: string }>
  ): Promise<void> {
    if (updates.length === 0) return;
    const now = Date.now();
    const statements: SqlBatchStatement[] = updates.map((item) => ({
      statement: `UPDATE questions
           SET correct_option_id = ?, updated_at = ?
           WHERE id = ? AND exam_id = ?`,
      values: [item.correctOptionId, now, item.questionId, examId],
    }));
    statements.push({
      statement: `UPDATE exams SET updated_at = ? WHERE id = ?`,
      values: [now, examId],
    });
    await this.driver.transaction(async () => {
      if (this.driver.executeSet) {
        await this.driver.executeSet(statements);
      } else {
        for (const s of statements) {
          await this.driver.run(s.statement, s.values ?? []);
        }
      }
    });
    await this.driver.flush();
  }

  async deleteQuestion(questionId: string, examId: string): Promise<void> {
    await this.driver.transaction(async () => {
      await this.driver.run(`DELETE FROM questions WHERE id = ?`, [questionId]);
      await this.driver.run(`UPDATE exams SET updated_at = ? WHERE id = ?`, [
        Date.now(),
        examId,
      ]);
    });
    await this.mediaRepo.pruneOrphans();
    await this.driver.flush();
  }

  async deleteExam(examId: string): Promise<void> {
    await this.driver.transaction(async () => {
      await this.driver.run(`DELETE FROM exams WHERE id = ?`, [examId]);
    });
    await this.mediaRepo.pruneOrphans();
    await this.driver.flush();
  }
}
