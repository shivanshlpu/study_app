import React, { useEffect, useState } from 'react';
import { Clock, Flame, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { DashboardSummary } from '../db/repositories/dashboardRepository';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { TrendCharts } from '../components/common/TrendCharts';
import { formatHumanDuration } from '../engine/timer';
import { formatScore } from '../engine/scoring';
import studyEmptyImg from '../assets/images/study-empty.jpg';

interface DashboardScreenProps {
  onNavigate: (route: AppRoute) => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({ onNavigate }) => {
  const { db } = useApp();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'exam' | 'practice'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '7d' | '30d'>('all');

  useEffect(() => {
    if (!db) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await db.dashboard.getDashboardSummary();
        if (active) setSummary(res);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [db]);

  const now = Date.now();
  const filteredHistory = (summary?.history ?? []).filter((item) => {
    if (modeFilter !== 'all' && item.mode !== modeFilter) return false;
    if (dateFilter !== 'all') {
      const days = dateFilter === '7d' ? 7 : 30;
      const cutoff = now - days * 24 * 60 * 60 * 1000;
      if ((item.endedAt ?? item.startedAt) < cutoff) return false;
    }
    const q = search.trim().toLowerCase();
    if (q && !item.examTitleSnapshot.toLowerCase().includes(q)) return false;
    return true;
  });

  const trendPoints = (summary?.history ?? []).map((h) => ({
    label: new Date(h.endedAt ?? h.startedAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    }),
    scorePct: h.maxScore > 0 ? Math.max(0, (h.score / h.maxScore) * 100) : 0,
    accuracyPct: h.accuracyPct,
  }));

  return (
    <div className="pb-24 md:pb-12">
      <PageHeader title="Progress Dashboard" subtitle="Analytics, weak topics & test history" />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {loading ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-secondary)]">
            Calculating offline analytics...
          </div>
        ) : !summary || summary.totalCompletedAttempts === 0 ? (
          <EmptyState
            imageSrc={studyEmptyImg}
            imageAlt="Study notebook with warm coffee mug"
            title="No completed tests yet"
            description="Complete a Practice or Proctored Exam session from your study library to unlock score trends, topic insights, and streak tracking."
            actionLabel="Browse Study Library"
            onAction={() => onNavigate({ name: 'exams' })}
          />
        ) : (
          <>
            {/* Overview Stats */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <p className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  Streak
                </p>
                <p className="text-xl font-extrabold tabular-nums">
                  {summary.currentStreakDays} {summary.currentStreakDays === 1 ? 'day' : 'days'}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <p className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-sky-500" />
                  Study Time
                </p>
                <p className="text-xl font-extrabold tabular-nums">
                  {formatHumanDuration(summary.totalStudyTimeMs)}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <p className="text-xs text-[var(--text-secondary)]">Overall Acc.</p>
                <p className="text-xl font-extrabold tabular-nums text-[var(--accent)]">
                  {summary.overallAccuracyPct}%
                </p>
              </div>
            </div>

            <TrendCharts points={trendPoints} />

            {/* Weak & Strong Topics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
                <h3 className="font-bold text-sm inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                  <TrendingDown className="w-4 h-4" />
                  Weak Topics (&lt;70%)
                </h3>
                {summary.weakTopics.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No weak topics detected yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {summary.weakTopics.map((t) => (
                      <div key={t.topic} className="flex items-center justify-between text-xs">
                        <span className="truncate pr-2 font-medium">{t.topic}</span>
                        <span className="font-bold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                          {t.accuracyPct}% ({t.correct}/{t.correct + t.wrong})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
                <h3 className="font-bold text-sm inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="w-4 h-4" />
                  Strong Topics (≥70%)
                </h3>
                {summary.strongTopics.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Keep practicing to build strong topics.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {summary.strongTopics.map((t) => (
                      <div key={t.topic} className="flex items-center justify-between text-xs">
                        <span className="truncate pr-2 font-medium">{t.topic}</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                          {t.accuracyPct}% ({t.correct}/{t.correct + t.wrong})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* History Search & Filters */}
            <section className="space-y-3">
              <h2 className="font-bold text-base">Test History ({filteredHistory.length})</h2>

              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search test history..."
                  className="w-full min-h-12 pl-10 pr-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {(['all', 'exam', 'practice'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`min-h-10 px-3 rounded-full text-xs font-semibold capitalize border ${
                      modeFilter === m
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {m === 'all' ? 'All Modes' : m}
                  </button>
                ))}
                {(['all', '7d', '30d'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDateFilter(d)}
                    className={`min-h-10 px-3 rounded-full text-xs font-semibold border ${
                      dateFilter === d
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {d === 'all' ? 'Any Date' : d === '7d' ? 'Last 7 days' : 'Last 30 days'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate({ name: 'results', attemptId: item.id })}
                    className="w-full text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 space-y-1.5 hover:border-[var(--accent)] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        {item.mode}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {new Date(item.endedAt ?? item.startedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm truncate">{item.examTitleSnapshot}</h3>
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="tabular-nums">
                        Score: <strong>{formatScore(item.score)}</strong> /{' '}
                        {formatScore(item.maxScore)}
                      </span>
                      <span className="tabular-nums">
                        Acc: <strong>{item.accuracyPct}%</strong> •{' '}
                        {formatHumanDuration(item.totalDurationMs)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
