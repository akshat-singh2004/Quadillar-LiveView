import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { ArrowLeft, Mail, Scale } from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service, Sandbox Simulation Disclaimer, and workspace governance terms for Quadillar LiveView by Quadillar ConTech Pvt. Ltd.",
};

export default function TermsOfServicePage() {
  return (
    <div className="ql-mkt-root min-h-[100dvh] antialiased">
      <header className="sticky top-0 z-30 ql-mkt-nav-solid ql-mkt-border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/sandbox" className="flex items-center gap-2.5 group">
            <span className="ql-brand-tile inline-flex h-9 w-9 items-center justify-center rounded-xl border">
              <QuadillarLogo size={26} mode="mark" />
            </span>
            <span className="ql-mkt-ink text-sm font-semibold tracking-tight">
              Quadillar LiveView
            </span>
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <Link href="/privacy" className="ql-mkt-nav-link">
              Privacy Policy
            </Link>
            <Link
              href="/sandbox"
              className="ql-mkt-btn-secondary inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-medium"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8">
        <div className="space-y-3">
          <div className="ql-mkt-muted inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.2em]">
            <Scale className="h-3.5 w-3.5 text-emerald-500" />
            Terms & Platform Governance
          </div>
          <h1 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-[-0.03em]">
            Terms of Service
          </h1>
          <p className="ql-mkt-muted text-sm">
            Effective Date: December 2026 • Quadillar ConTech Pvt. Ltd. (CIN:
            U43299UP2026PTC247112; DPIIT: DIPP261734), Lucknow, Uttar Pradesh, India.
          </p>
        </div>

        <div className="ql-mkt-card rounded-3xl border p-6 sm:p-10 space-y-8 text-sm leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">1. Platform Scope</h2>
            <p className="ql-mkt-muted">
              Quadillar LiveView is a construction governance, spatial verification, and
              commercial workflow platform operated by Quadillar ConTech Pvt. Ltd. By accessing
              the flagship website, interactive sandbox, or a provisioned production workspace,
              you agree to these Terms of Service and our{" "}
              <Link href="/privacy" className="underline underline-offset-2 ql-mkt-ink">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">
              2. Interactive Sandbox & Simulation Disclaimer
            </h2>
            <p className="ql-mkt-muted">
              All 3D models, wind-load interlocks, BOQ quantities, financial figures, and voice
              scenarios displayed inside the public sandbox (<code className="font-mono">/sandbox</code>{" "}
              and <code className="font-mono">/sandbox/workspace</code>) are illustrative
              simulations for product evaluation only. They do not represent live client projects
              or constitute certified structural engineering, safety, financial, or legal advice.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">
              3. Engineering & Statutory Responsibility
            </h2>
            <p className="ql-mkt-muted">
              Quadillar LiveView automates rule checks (such as IS 456, IS 875, CPWD Clause 42, and
              cryptographic hashing) as decision-support governance tooling. Final structural
              sign-off, site safety clearance, statutory filings, and financial certifications
              remain the responsibility of the licensed structural engineers, project directors,
              and contracting entities designated by the customer.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">
              4. Intellectual Property & Customer Data Ownership
            </h2>
            <p className="ql-mkt-muted">
              Customers retain full ownership of all BIM models, drawings, inspection logs, and
              commercial documents uploaded to their production workspace. Quadillar retains all
              rights to the LiveView software architecture, visual brand marks, source code, and
              proprietary governance algorithms.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">5. Governing Law & Jurisdiction</h2>
            <p className="ql-mkt-muted">
              These Terms are governed by the laws of India, including the Information Technology
              Act, 2000 and the Bharatiya Sakshya Adhiniyam, 2023 as applicable. Disputes arising
              under these Terms shall be subject to the exclusive jurisdiction of the competent
              courts in Lucknow, Uttar Pradesh, India.
            </p>
          </section>

          <section className="pt-4 ql-mkt-border-t space-y-2">
            <h2 className="ql-mkt-ink text-base font-semibold">6. Contact</h2>
            <p className="ql-mkt-muted">
              Questions regarding enterprise licensing, pilots, or these Terms can be directed to:
            </p>
            <a
              href={supportMailto("Terms & Licensing Inquiry — Quadillar LiveView")}
              className="ql-mkt-btn-secondary inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-mono"
            >
              <Mail className="h-3.5 w-3.5" /> {SUPPORT_EMAIL}
            </a>
          </section>
        </div>
      </main>
    </div>
  );
}
