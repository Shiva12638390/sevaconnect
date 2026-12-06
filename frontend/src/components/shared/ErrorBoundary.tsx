import React from "react";
import { Link } from "react-router-dom";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Deliberately avoid logging raw props/tokens in production
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="mx-auto flex min-h-[65vh] w-full max-w-lg items-center justify-center px-4 py-12">
        <Card className="w-full">
          <CardContent className="space-y-4 p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground">
              Something went wrong
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              We hit an unexpected display error. Reload the page or return to the home view to continue safely.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button type="button" onClick={() => window.location.reload()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Reload Page
              </Button>
              <Link
                to="/"
                onClick={() => this.setState({ hasError: false })}
                className="inline-flex h-10 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Go Home
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }
}
