import React from 'react';
import {
  BarChart3,
  BookOpen,
  Home,
  PlusCircle,
  Settings,
} from 'lucide-react';
import type { MainTab } from '../../types/navigation';
import appIconPng from '../../assets/images/revision-note-icon.png';

interface BottomNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
}

const TABS: Array<{
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'exams', label: 'Library', icon: BookOpen },
  { id: 'create', label: 'Create', icon: PlusCircle },
  { id: 'dashboard', label: 'Progress', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const DesktopNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <header className="hidden md:block sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <img
            src={appIconPng}
            alt="Revision Note"
            className="w-8 h-8 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
          />
          <span className="font-editorial font-bold text-base tracking-tight whitespace-nowrap text-[var(--text-primary)]">
            Revision Note
          </span>
        </button>

        <nav aria-label="Desktop Navigation" className="flex items-center gap-1 shrink-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-9 px-3 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Primary Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md safe-pb shadow-[0_-6px_24px_rgba(16,24,40,0.06)]"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 px-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-14 flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[var(--accent)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <span
                className={`px-3 py-1 rounded-full transition-colors ${
                  active ? 'bg-[var(--accent-soft)]' : ''
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
              </span>
              <span className="truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
