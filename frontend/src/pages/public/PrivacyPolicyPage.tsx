import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { PageHeader } from "../../components/shared/PageHeader";
import { Card, CardContent } from "../../components/ui/card";

export function PrivacyPolicyPage() {
  return (
    <PageTransition>
      <div className="mx-auto w-full min-w-0 max-w-3xl space-y-6 py-4 sm:py-6">
        <PageHeader
          eyebrow="Legal & Data Protection"
          title="Privacy Policy"
          subtitle="How SevaConnect collects, protects, stores, and lets you remove your personal volunteer data."
        />

        <Card>
          <CardContent className="space-y-6 p-6 text-sm leading-relaxed text-foreground/90 sm:p-8">
            <div className="flex items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-950 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden="true" />
              <p>
                Effective Date: December 2026. By registering as a volunteer or coordinator on SevaConnect, you agree to the practices described below.
              </p>
            </div>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">1. Information We Collect</h2>
              <p className="text-muted-foreground">
                We collect account details you submit during onboarding: full name, email address, phone number, emergency contact information, city/pincode, volunteering skills, availability preferences, attendance timestamps, and optional avatars or identity verification documents. Live GPS coordinates are requested only when you tap location search or geofenced check-in.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">2. Private Document &amp; File Storage</h2>
              <p className="text-muted-foreground">
                Uploaded identity documents and avatars are validated by file signature and stored in authenticated MongoDB GridFS storage with strict access controls. Identity verification documents are accessible solely to the uploading volunteer and authorized NGO Administrators—never exposed publicly or to peer volunteers or event coordinators.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">3. Local Storage, Offline Cache &amp; Security</h2>
              <p className="text-muted-foreground">
                Session tokens are stored in browser local storage to authenticate API requests, and approved volunteers may optionally cache their signed QR badge and assigned shifts offline in IndexedDB. Passwords and 6+ digit QR PINs are hashed with Argon2id. Service worker caches store only static application assets and never store private API or authentication responses.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">4. Retention, Deletion &amp; Your Rights</h2>
              <p className="text-muted-foreground">
                You may update your profile details or permanently delete your account, uploaded files, refresh tokens, notifications, and active registrations at any time from your{" "}
                <Link to="/profile" className="font-semibold text-primary hover:underline">
                  Profile &amp; ID settings
                </Link>
                . Aggregate anonymous attendance metrics may be retained solely to preserve nonprofit compliance audits without identifying details. For privacy requests, contact{" "}
                <a href="mailto:hello@sevaconnect.org" className="font-semibold text-primary hover:underline">
                  hello@sevaconnect.org
                </a>
                .
              </p>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs">
              <Link to="/terms" className="font-semibold text-primary hover:underline">
                Read Terms of Service →
              </Link>
              <Link to="/register" className="font-semibold text-muted-foreground hover:text-foreground hover:underline">
                Back to Registration
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
