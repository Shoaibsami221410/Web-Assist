import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ChatCircleDots, CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { getDashboardSession } from "../../lib/session";
import { getSupabaseConfig } from "../../lib/supabase/config";
import { LoginForm } from "../../components/login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

const highlights = [
  "Isolated workspace, websites, and knowledge base per business",
  "Full control over your assistant name, icon, colors, and theme",
  "Grounded answers in Bangla, English, and Banglish with human handover",
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; mode?: string; notice?: string }>;
}) {
  const existingSession = await getDashboardSession();
  if (existingSession) redirect("/dashboard");

  const { error, mode, notice } = await searchParams;
  const supabaseConfigured = getSupabaseConfig() !== null;
  const isDev = process.env.NODE_ENV !== "production";

  return (
    <main id="main-content" className="min-h-screen bg-[#000000] px-4 py-12 sm:py-20 flex items-center justify-center">
      <div className="w-full max-w-[960px] grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-stretch">
        {/* Left editorial panel */}
        <section className="rounded-3xl border border-[#313131] bg-[#131209] p-6 sm:p-8 flex flex-col justify-between gap-8">
          <div>
            <Link
              href="/"
              className="caption-1 inline-flex items-center gap-2 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors duration-300"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              Back to landing page
            </Link>

            <div className="mt-8 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E8C547] bg-[#E8C547] text-[#000000]">
                <ChatCircleDots size={20} weight="fill" aria-hidden="true" />
              </span>
              <div>
                <p className="title-3 text-[#FFFFFF]">WebAssist AI</p>
                <p className="caption-5 text-[#A1A1AA]">Client workspace portal</p>
              </div>
            </div>

            <h1 className="heading-3 hero-heading-gradient mt-6">
              One private dashboard
              <br />
              for every business.
            </h1>

            <p className="body-6 mt-4 text-[#A1A1AA]">
              Sign in with Google or email to manage your own website domains, train your assistant on your policies,
              and customize how your chat widget looks on your site.
            </p>
          </div>

          <ul className="grid gap-3 list-none p-0 m-0 border-t border-[#313131] pt-6">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <CheckCircle size={18} weight="fill" aria-hidden="true" className="mt-0.5 shrink-0 text-[#E8C547]" />
                <span className="caption-2 text-[#E4E4E7]">{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Right auth card */}
        <section className="rounded-3xl border border-[#313131] bg-[#181818] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Account access</p>
            <h2 className="heading-5 mt-2 text-[#FFFFFF]">Sign in or create your workspace</h2>

            <div className="mt-6">
              {!supabaseConfigured && !isDev ? (
                <p role="alert" className="body-6 rounded-xl border border-[#F87171]/40 bg-[#1F1F1F] p-4 text-[#F87171]">
                  Workspace sign in is unavailable. Configure your Supabase URL and anonymous key on the server.
                </p>
              ) : (
                <LoginForm
                  initialMode={mode === "signup" ? "signup" : "signin"}
                  serverError={error}
                  serverNotice={notice}
                  supabaseConfigured={supabaseConfigured}
                  isDev={isDev}
                />
              )}
            </div>
          </div>

          <p className="caption-5 border-t border-[#313131] pt-4 text-[#71717a]">
            By continuing you agree to the draft{" "}
            <Link href="/legal/terms" className="text-[#A1A1AA] underline underline-offset-4 hover:text-[#FFFFFF]">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/legal/privacy" className="text-[#A1A1AA] underline underline-offset-4 hover:text-[#FFFFFF]">
              Privacy notice
            </Link>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
