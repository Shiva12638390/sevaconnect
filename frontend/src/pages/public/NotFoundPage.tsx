import { Link } from "react-router-dom";
import { Compass, Home, SearchX } from "lucide-react";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { Card, CardContent } from "../../components/ui/card";

export function NotFoundPage() {
  return (
    <PageTransition>
      <div className="mx-auto flex min-h-[60vh] w-full max-w-lg items-center justify-center py-10">
        <Card className="w-full text-center">
          <CardContent className="space-y-4 p-6 sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <SearchX className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ember-600 dark:text-ember-400">
              Error 404
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Page not found
            </h1>
            <p className="text-sm text-muted-foreground">
              The page you requested does not exist or may have moved. Browse active volunteer drives or return home.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-95"
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                Back Home
              </Link>
              <Link
                to="/nearby"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <Compass className="h-3.5 w-3.5 text-ember-500" aria-hidden="true" />
                Explore Nearby Events
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
