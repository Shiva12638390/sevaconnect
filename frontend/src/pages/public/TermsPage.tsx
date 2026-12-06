import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { PageHeader } from "../../components/shared/PageHeader";
import { Card, CardContent } from "../../components/ui/card";

export function TermsPage() {
  return (
    <PageTransition>
      <div className="mx-auto w-full min-w-0 max-w-3xl space-y-6 py-4 sm:py-6">
        <PageHeader
          eyebrow="Community Guidelines"
          title="Terms of Service"
          subtitle="Clear rules for participating in SevaConnect volunteer drives, event coordination, and verified attendance."
        />

        <Card>
          <CardContent className="space-y-6 p-6 text-sm leading-relaxed text-foreground/90 sm:p-8">
            <div className="flex items-start gap-3 rounded-2xl border border-ember-200 bg-ember-50/70 p-4 text-xs text-ember-950 dark:border-ember-800/70 dark:bg-ember-950/30 dark:text-ember-100">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-ember-600 dark:text-ember-400" aria-hidden="true" />
              <p>
                Effective Date: December 2026. These terms govern public volunteer access and staff coordination on SevaConnect.
              </p>
            </div>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">1. Account Eligibility &amp; Approval</h2>
              <p className="text-muted-foreground">
                New volunteer accounts begin in pending status until reviewed and approved by an NGO Administrator. You agree to provide accurate personal and emergency contact information, keep your password and QR security PIN confidential, and never share QR badges or attempt unauthorized privilege escalation.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">2. Code of Conduct &amp; Field Safety</h2>
              <p className="text-muted-foreground">
                Volunteers and coordinators must treat community beneficiaries, partner staff, and fellow volunteers with respect, adhere to event safety instructions, and record honest check-in and check-out hours. False check-ins, harassment, or abuse of event communication channels may result in immediate suspension or permanent account removal.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">3. Attendance Records &amp; Certificates</h2>
              <p className="text-muted-foreground">
                Service hours count toward certificates and milestones only after Coordinator or Administrator approval. SevaConnect reserves the right to review, adjust, or revoke certificates in cases of verified discrepancy or policy violations.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-foreground">4. Service Availability &amp; Liability</h2>
              <p className="text-muted-foreground">
                SevaConnect coordinates volunteer logistics in good faith and is provided as-is. Participation in outdoor relief, health, environmental, or educational events is voluntary, and volunteers should follow on-site briefings and medical/safety precautions at all times.
              </p>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs">
              <Link to="/privacy" className="font-semibold text-primary hover:underline">
                Read Privacy Policy →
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
