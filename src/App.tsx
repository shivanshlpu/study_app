import React, { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { AppProvider, useApp } from './state/AppContext';
import { routeToTab, type AppRoute, type MainTab } from './types/navigation';
import { BottomNav, DesktopNav } from './components/layout/BottomNav';
import { HomeScreen } from './screens/HomeScreen';
import { MyExamsScreen } from './screens/MyExamsScreen';
import { ExamDetailScreen } from './screens/ExamDetailScreen';
import { ExamSetupScreen } from './screens/ExamSetupScreen';
import { CreateHubScreen } from './screens/CreateHubScreen';
import { PasteImportScreen } from './screens/PasteImportScreen';
import { PdfImportScreen } from './screens/PdfImportScreen';
import { ImportPreviewScreen } from './screens/ImportPreviewScreen';
import { TestRunnerScreen } from './screens/TestRunnerScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { NoteDetailScreen } from './screens/NoteDetailScreen';

const AppRouter: React.FC = () => {
  const { loading, error, reloadApp } = useApp();
  const [stack, setStack] = useState<AppRoute[]>([{ name: 'home' }]);

  const current = stack[stack.length - 1];

  const navigate = useCallback((next: AppRoute) => {
    setStack((prev) => {
      // Avoid stacking back onto testRunner when leaving results -> testRunner
      if (next.name === 'home') return [{ name: 'home' }];
      if (next.name === 'results' && prev[prev.length - 1]?.name === 'testRunner') {
        const withoutRunner = prev.slice(0, -1);
        return [...withoutRunner, next];
      }
      return [...prev, next];
    });
    window.scrollTo(0, 0);
  }, []);

  const goBack = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ name: 'home' }]));
    window.scrollTo(0, 0);
  }, []);

  const handleSelectTab = useCallback((tab: MainTab) => {
    setStack([{ name: tab }]);
    window.scrollTo(0, 0);
  }, []);

  // Handle Android back button when NOT inside TestRunner (TestRunner handles its own back confirm)
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || current.name === 'testRunner') return;
    let listener: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener('backButton', ({ canGoBack }) => {
      if (stack.length > 1) {
        goBack();
      } else if (current.name !== 'home') {
        setStack([{ name: 'home' }]);
      } else if (!canGoBack) {
        void CapApp.exitApp();
      }
    }).then((handle) => {
      listener = handle;
    });
    return () => {
      if (listener) void listener.remove();
    };
  }, [current.name, stack.length, goBack]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="w-10 h-10 rounded-2xl border-4 border-[var(--accent)] border-t-transparent animate-spin" />
        <p className="font-bold text-base">Opening Revision Note</p>
        <p className="text-xs text-[var(--text-secondary)]">
          Preparing your offline library...
        </p>
      </div>
    );
  }

  if (error) {
    const isLockedError = /locked|busy|code 5/i.test(error);
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4 max-w-md mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="font-bold text-lg">Database Failed to Start</h1>
          {isLockedError ? (
            <p className="text-sm text-[var(--text-secondary)]">
              The offline database was still busy from a previous session. Tap Try Again, or close the app completely and open it again.
            </p>
          ) : null}
          <p className="text-xs text-[var(--text-secondary)] break-words opacity-80">{error}</p>
        </div>
        <button
          type="button"
          onClick={reloadApp}
          className="min-h-12 px-5 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Try Again
        </button>
      </div>
    );
  }

  const hideBottomNav =
    current.name === 'testRunner' || current.name === 'importPreview';

  const renderScreen = () => {
    switch (current.name) {
      case 'home':
        return <HomeScreen onNavigate={navigate} />;
      case 'exams':
        return (
          <MyExamsScreen
            initialSubject={current.subject}
            initialSection={current.section}
            onNavigate={navigate}
          />
        );
      case 'noteDetail':
        return (
          <NoteDetailScreen
            noteId={current.noteId}
            onNavigate={navigate}
            onBack={goBack}
          />
        );
      case 'examDetail':
        return (
          <ExamDetailScreen
            examId={current.examId}
            onNavigate={navigate}
            onBack={goBack}
          />
        );
      case 'examSetup':
        return (
          <ExamSetupScreen
            examId={current.examId}
            examTitle={current.examTitle}
            questions={current.questions}
            sections={current.sections}
            defaultCorrect={current.defaultCorrect}
            defaultWrong={current.defaultWrong}
            defaultTimeLimitSec={current.defaultTimeLimitSec}
            parentAttemptId={current.parentAttemptId}
            onNavigate={navigate}
            onBack={goBack}
          />
        );
      case 'create':
        return <CreateHubScreen onNavigate={navigate} />;
      case 'createPaste':
        return (
          <PasteImportScreen
            initialText={current.initialText}
            initialKeyText={current.initialKeyText}
            initialTitle={current.initialTitle}
            editingExamId={current.editingExamId}
            onNavigate={navigate}
            onBack={goBack}
          />
        );
      case 'createPdf':
        return <PdfImportScreen onNavigate={navigate} onBack={goBack} />;
      case 'importPreview':
        return (
          <ImportPreviewScreen
            initialTitle={current.title}
            sourceType={current.sourceType}
            sourceFilename={current.sourceFilename}
            initialDrafts={current.drafts}
            editingExamId={current.editingExamId}
            pdfFileData={current.pdfFileData}
            garbledNotice={current.garbledNotice}
            onNavigate={navigate}
            onBack={goBack}
          />
        );
      case 'testRunner':
        return <TestRunnerScreen attemptId={current.attemptId} onNavigate={navigate} />;
      case 'results':
        return (
          <ResultsScreen
            attemptId={current.attemptId}
            onNavigate={navigate}
            onBack={goBack}
          />
        );
      case 'dashboard':
        return <DashboardScreen onNavigate={navigate} />;
      case 'settings':
        return <SettingsScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {!hideBottomNav && (
        <DesktopNav activeTab={routeToTab(current)} onSelectTab={handleSelectTab} />
      )}
      {renderScreen()}
      {!hideBottomNav && (
        <BottomNav activeTab={routeToTab(current)} onSelectTab={handleSelectTab} />
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
};

export default App;
