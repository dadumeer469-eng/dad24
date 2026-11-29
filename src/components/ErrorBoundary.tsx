import React, { Component } from "react";
import { RefreshCw, AlertTriangle } from "lucide-react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare setState: (state: Partial<ErrorBoundaryState>) => void;
  state: ErrorBoundaryState = { hasError: false, errorMessage: "" };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected application error",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[DaduFood ErrorBoundary]", error, info.componentStack);
  }

  handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, errorMessage: "" });
    }
  };

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#FAFAFC] dark:bg-[#0B0B0F] flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#14141A] border border-[#E6E6EE] dark:border-[#272733] p-6 sm:p-8 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FFF0F5] dark:bg-[#2A101B] border border-[#D70F64]/20 flex items-center justify-center">
            <AlertTriangle className="w-8 h-8 text-[#D70F64]" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-[#14141A] dark:text-white tracking-tight">
              Kuch masla aa gaya hai
            </h1>
            <p className="text-sm text-[#5A5A6B] dark:text-[#A1A1B2] leading-relaxed">
              Page reload karein — aapka cart aur account safe hai. Agar masla jari rahe to WhatsApp 03277004471 par rabta karein.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500 bg-zinc-50 dark:bg-zinc-900/70 rounded-xl px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[46px] px-4 py-3 rounded-2xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Reload App</span>
            </button>
            <button
              type="button"
              onClick={this.handleReset}
              className="min-h-[46px] px-4 py-3 rounded-2xl bg-[#F4F4F8] dark:bg-[#1E1E28] hover:bg-[#EAEAF0] dark:hover:bg-[#282834] text-[#14141A] dark:text-white font-bold text-sm cursor-pointer transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }
}
