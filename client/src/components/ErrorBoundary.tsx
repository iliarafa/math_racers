import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw, Home } from 'lucide-react';
import { RaceNotice } from './RaceNotice';
import { Link } from 'wouter';

interface Props {
  children: ReactNode;
  fallbackMessage?: string;
}

interface State {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: undefined, errorInfo: undefined });
  };

  render() {
    if (this.state.hasError) {
      return (
        <RaceNotice label="Race control" title="Something went wrong"
          actions={<>
            <button type="button" onClick={this.handleReset} className="notice-primary">
              <RotateCcw size={20} /> Try Again
            </button>
            <Link href="/" onClick={this.handleReset} className="notice-secondary">
              <Home size={16} /> Go Home
            </Link>
          </>}>
          {this.props.fallbackMessage && <p>{this.props.fallbackMessage}</p>}
          {process.env.NODE_ENV === 'development' && this.state.error && (
            <div className="mt-4 rounded-xl bg-school-panel p-4 text-left text-sm">
              <p className="mb-2 font-mono text-[#ff8888] [overflow-wrap:anywhere]">{this.state.error.toString()}</p>
              {this.state.errorInfo && (
                <pre className="max-h-40 overflow-auto text-xs text-[#c5cede]">{this.state.errorInfo.componentStack}</pre>
              )}
            </div>
          )}
        </RaceNotice>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
