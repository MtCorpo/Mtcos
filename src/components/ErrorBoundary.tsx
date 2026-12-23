import { Component, type ErrorInfo, type ReactNode } from 'react';
import { FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../lib/firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuota: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    isQuota: false,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const msg = error?.message || 'Unexpected application error.';
    const isQuota =
      msg.includes('Quota exceeded') ||
      msg.includes('Free daily read units') ||
      msg.includes('Free daily write units');
    return { hasError: true, message: msg, isQuota };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MTC Control ErrorBoundary:', error, info);
  }

  public render() {
    if (!this.state.hasError) return this.props.children;

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIREBASE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <div className="max-w-lg w-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-6 space-y-4">
          <h1 className="text-lg font-semibold text-red-700 dark:text-red-400">
            {this.state.isQuota ? 'Firestore Daily Quota Reached' : 'Application Error'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {this.state.isQuota
              ? 'Free daily Firestore usage quota has been reached. Quotas reset daily at midnight Pacific (see Firebase Spark Enterprise pricing).'
              : 'An operation failed while processing data. Details are logged for diagnostics.'}
          </p>
          <pre className="p-3 text-[11px] font-mono rounded bg-slate-950 text-slate-100 overflow-x-auto max-h-40 whitespace-pre-wrap break-all">
            {this.state.message}
          </pre>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '', isQuota: false })}
              className="px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
            >
              Return to workspace
            </button>
            {this.state.isQuota && (
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Open Firebase Console database settings
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}
