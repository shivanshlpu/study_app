import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { StatusBar } from '@capacitor/status-bar';

interface ExamSecurityNativePlugin {
  enableSecureMode(): Promise<void>;
  disableSecureMode(): Promise<void>;
}

const ExamSecurity = registerPlugin<ExamSecurityNativePlugin>('ExamSecurity');

export interface ProctoringHandles {
  cleanup: () => Promise<void>;
}

export async function enterExamFocusEnvironment(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser fullscreen may require direct gesture or be unsupported
    }
    return;
  }

  try {
    await KeepAwake.keepAwake();
  } catch {
    // Ignore if unavailable
  }

  try {
    await StatusBar.hide();
  } catch {
    // Ignore
  }

  try {
    await ExamSecurity.enableSecureMode();
  } catch {
    // Ignore if running in older native shell without ExamSecurity plugin
  }
}

export async function exitExamFocusEnvironment(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
    return;
  }

  try {
    await ExamSecurity.disableSecureMode();
  } catch {
    // Ignore
  }

  try {
    await StatusBar.show();
  } catch {
    // Ignore
  }

  try {
    await KeepAwake.allowSleep();
  } catch {
    // Ignore
  }
}

export async function attachExamListeners(callbacks: {
  onLeaveApp: () => void;
  onReturnApp: () => void;
  onHardwareBack: () => void;
}): Promise<ProctoringHandles> {
  const cleanups: Array<() => void> = [];

  if (Capacitor.isNativePlatform()) {
    const stateHandle = await App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        callbacks.onLeaveApp();
      } else {
        callbacks.onReturnApp();
      }
    });
    const backHandle = await App.addListener('backButton', () => {
      callbacks.onHardwareBack();
    });
    cleanups.push(() => {
      void stateHandle.remove();
      void backHandle.remove();
    });
  } else {
    let wasHidden = false;
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true;
        callbacks.onLeaveApp();
      } else if (document.visibilityState === 'visible' && wasHidden) {
        wasHidden = false;
        callbacks.onReturnApp();
      }
    };
    const onPopState = () => {
      window.history.pushState({ examLock: true }, '');
      callbacks.onHardwareBack();
    };
    window.history.pushState({ examLock: true }, '');
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('popstate', onPopState);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('popstate', onPopState);
    });
  }

  return {
    cleanup: async () => {
      for (const fn of cleanups) fn();
    },
  };
}
