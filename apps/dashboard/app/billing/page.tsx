import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createStore } from "@webassist/database";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { getDashboardSession } from "../../lib/session";
import { getBillingSnapshot } from "../../lib/billing";
import { FloatingNav } from "../../components/floating-nav";
import { BillingManager } from "../../components/billing-manager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plans and billing",
  robots: { index: false, follow: false },
};

interface BillingPageProps {
  searchParams?: Promise<{ payment?: string }>;
}

export default async function BillingPage({ searchParams }: BillingPageProps) {
  const session = await getDashboardSession();
  if (!session) redirect("/login");

  const resolvedParams = searchParams ? await searchParams : undefined;
  const snapshot = await getBillingSnapshot(createStore(), session.organizationId);
  if (!snapshot) redirect("/dashboard");

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF]">
      <FloatingNav />

      <main id="main-content" className="mx-auto max-w-[1120px] px-4 pt-32 pb-24">
        <Link
          href="/dashboard"
          className="caption-1 inline-flex items-center gap-2 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors duration-300"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          Back to workspace
        </Link>

        <div className="mt-6 mb-8 max-w-[700px]">
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Account & Billing</p>
          <h1 className="heading-3 mt-2 text-[#FFFFFF]">Plans and monthly usage</h1>
          <p className="body-3 mt-3 text-[#A1A1AA]">
            Track your workspace allowance, compare what each tier unlocks, and manage your subscription in one place.
          </p>
        </div>

        <BillingManager
          initialSnapshot={snapshot}
          userRole={session.role}
          paymentBanner={resolvedParams?.payment ?? null}
        />

        <nav aria-label="Legal information" className="mt-10 flex flex-wrap gap-6 border-t border-[#313131] pt-6">
          <Link href="/legal/terms" className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF]">
            Terms of service
          </Link>
          <Link href="/legal/privacy" className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF]">
            Privacy notice
          </Link>
          <Link href="/legal/cookies" className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF]">
            Browser storage notice
          </Link>
        </nav>
      </main>
    </div>
  );
}
