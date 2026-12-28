"use client";

import { useEffect, useState } from "react";
import { Silkscreen } from "next/font/google";
import Link from "next/link";

const silkscreen = Silkscreen({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export type PixelErrorCode = "401" | "403" | "429" | "503";

interface ErrorPreset {
  code: PixelErrorCode;
  title: string;
  line1: string;
  line2: string;
  accent: string;
  accentDark: string;
  accentShadow: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
}

const PRESETS: Record<PixelErrorCode, ErrorPreset> = {
  "401": {
    code: "401",
    title: "Unauthorized",
    line1: "You need to sign in to view this page.",
    line2: "Your session may have expired. Sign in to continue.",
    accent: "#D97706",
    accentDark: "#B45309",
    accentShadow: "#FDE68A",
    primaryLabel: "Sign In",
    primaryHref: "/login",
    secondaryLabel: "Return home",
  },
  "403": {
    code: "403",
    title: "Access Denied",
    line1: "You do not have permission to open this resource.",
    line2: "Switch to an authorized account or return to your workspace.",
    accent: "#DC2626",
    accentDark: "#B91C1C",
    accentShadow: "#FECACA",
    primaryLabel: "Open Workspace",
    primaryHref: "/dashboard",
    secondaryLabel: "Return home",
  },
  "429": {
    code: "429",
    title: "Too Many Requests",
    line1: "Whoa, slow down! You sent too many requests in a short time.",
    line2: "Wait a moment for the cooldown to finish, then try again.",
    accent: "#EA580C",
    accentDark: "#C2410C",
    accentShadow: "#FED7AA",
    primaryLabel: "Go Home",
    primaryHref: "/",
    secondaryLabel: "Try again now",
  },
  "503": {
    code: "503",
    title: "Service Unavailable",
    line1: "Our servers are taking a quick maintenance break.",
    line2: "Everything is safe and we will be back online shortly.",
    accent: "#2563EB",
    accentDark: "#1D4ED8",
    accentShadow: "#BFDBFE",
    primaryLabel: "Go Home",
    primaryHref: "/",
    secondaryLabel: "Check live status",
  },
};

export function PixelErrorPage({ code }: { code: PixelErrorCode }) {
  const preset = PRESETS[code];

  // Interactive states per error type
  const [pulseCount, setPulseCount] = useState(0);
  const [pulsing, setPulsing] = useState(false);
  const [cooldown, setCooldown] = useState(code === "429" ? 30 : 0);
  const [healthStatus, setHealthStatus] = useState<"idle" | "checking" | "online" | "offline">("idle");

  useEffect(() => {
    if (code !== "429" || cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [code, cooldown]);

  function triggerPulse() {
    if (pulsing) return;
    setPulsing(true);
    setPulseCount((c) => c + 1);
    window.setTimeout(() => setPulsing(false), 450);
  }

  async function checkServiceHealth() {
    setHealthStatus("checking");
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      setHealthStatus(res.ok ? "online" : "offline");
    } catch {
      setHealthStatus("offline");
    }
  }

  return (
    <main
      id="main-content"
      className="min-h-screen bg-[#FFFFFF] text-[#1F1F1F] px-4 py-12 flex flex-col items-center justify-center text-center"
    >
      <style>{`
        @keyframes pxShake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          25% { transform: translate3d(-5px, 0, 0); }
          50% { transform: translate3d(5px, -2px, 0); }
          75% { transform: translate3d(-3px, 0, 0); }
        }
        @keyframes pxFloatSlow {
          0%, 100% { transform: translate3d(0, 0, 0); }
          50% { transform: translate3d(0, -5px, 0); }
        }
        @keyframes pxLedBlink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0.25; }
        }
        .px-shake {
          animation: pxShake 0.42s steps(3, end);
        }
        .px-float {
          animation: pxFloatSlow 2.6s ease-in-out infinite;
          will-change: transform;
        }
        .px-led-a {
          animation: pxLedBlink 0.9s steps(1, end) infinite;
        }
        .px-led-b {
          animation: pxLedBlink 1.3s steps(1, end) infinite 0.35s;
        }
        .px-action-btn {
          box-shadow:
            0 -4px 0 0 #1F1F1F,
            0 4px 0 0 #1F1F1F,
            -4px 0 0 0 #1F1F1F,
            4px 0 0 0 #1F1F1F,
            inset 0 -4px 0 0 ${preset.accentDark};
        }
        .px-action-btn:active {
          transform: translateY(2px);
        }
        @media (prefers-reduced-motion: reduce) {
          .px-float, .px-led-a, .px-led-b, .px-shake {
            animation: none !important;
          }
        }
      `}</style>

      <section
        role="alert"
        aria-labelledby="pixel-error-heading"
        className="w-full max-w-[740px] flex flex-col items-center"
      >
        {/* Pixel Art Scene + Giant Code */}
        <div
          onClick={triggerPulse}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              triggerPulse();
            }
          }}
          aria-label={`Error ${preset.code} illustration. Click to interact.`}
          className="w-full max-w-[620px] cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F] rounded-lg"
        >
          <div className="relative flex flex-col items-center">
            {/* Giant Pixel Code Backdrop */}
            <p
              className={`${silkscreen.className} text-[88px] sm:text-[128px] font-bold leading-none tracking-tight select-none`}
              style={{
                color: preset.accent,
                textShadow: `6px 6px 0 ${preset.accentShadow}`,
              }}
              aria-hidden="true"
            >
              {preset.code}
            </p>

            {/* Centered Pixel Icon Scene */}
            <div className={`-mt-6 sm:-mt-8 ${pulsing ? "px-shake" : "px-float"}`}>
              {code === "401" ? <PixelLockSvg accent={preset.accent} /> : null}
              {code === "403" ? <PixelShieldSvg accent={preset.accent} /> : null}
              {code === "429" ? <PixelHourglassSvg accent={preset.accent} /> : null}
              {code === "503" ? <PixelServerSvg accent={preset.accent} /> : null}
            </div>

            {/* Pixel Horizon Line */}
            <svg viewBox="0 0 560 12" className="w-full max-w-[520px] h-auto mt-2" shapeRendering="crispEdges" aria-hidden="true">
              <rect x="8" y="4" width="24" height="4" fill="#1F1F1F" />
              <rect x="40" y="4" width="64" height="4" fill="#1F1F1F" />
              <rect x="114" y="4" width="18" height="4" fill="#1F1F1F" />
              <rect x="140" y="4" width="280" height="4" fill="#1F1F1F" />
              <rect x="430" y="4" width="22" height="4" fill="#1F1F1F" />
              <rect x="460" y="4" width="66" height="4" fill="#1F1F1F" />
              <rect x="534" y="4" width="18" height="4" fill="#1F1F1F" />
            </svg>
          </div>
        </div>

        {/* Heading */}
        <h1
          id="pixel-error-heading"
          className={`${silkscreen.className} mt-5 text-[24px] sm:text-[34px] font-bold tracking-tight leading-tight`}
          style={{ color: preset.accent }}
        >
          {preset.title}
        </h1>

        <p className="mt-4 font-mono text-[15px] sm:text-[16px] leading-relaxed text-[#2E3436] max-w-[520px]">
          {preset.line1}
        </p>
        <p className="mt-1 font-mono text-[14px] sm:text-[15px] leading-relaxed text-[#52525B] max-w-[520px]">
          {preset.line2}
        </p>

        {/* Live Cooldown Badge for 429 */}
        {code === "429" ? (
          <p className="mt-4 font-mono text-[13px] rounded border border-[#FED7AA] bg-[#FFF7ED] px-3 py-1.5 text-[#C2410C]">
            {cooldown > 0 ? `Cooldown active: ${cooldown}s remaining` : "Cooldown complete. Ready to retry."}
          </p>
        ) : null}

        {/* Live Health Check Status for 503 */}
        {code === "503" && healthStatus !== "idle" ? (
          <p
            role="status"
            className={`mt-4 font-mono text-[13px] rounded border px-3 py-1.5 ${
              healthStatus === "online"
                ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                : healthStatus === "checking"
                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
            }`}
          >
            {healthStatus === "checking"
              ? "Checking server health..."
              : healthStatus === "online"
                ? "Server is back online! You can return home now."
                : "Still recovering. Please check again in a moment."}
          </p>
        ) : null}

        {/* Primary Pixel CTA */}
        <div className="mt-8">
          <Link
            href={preset.primaryHref}
            className={`${silkscreen.className} px-action-btn inline-flex items-center justify-center gap-3 px-7 py-3 text-[15px] sm:text-[16px] font-bold text-[#FFFFFF] transition-transform duration-100`}
            style={{ backgroundColor: preset.accent }}
          >
            <span>{preset.primaryLabel}</span>
          </Link>
        </div>

        {/* Bottom Divider & Secondary Action */}
        <div className="mt-8 flex w-full max-w-[380px] items-center justify-center gap-4">
          <span className="h-[2px] flex-1 bg-[#71717A]/50" aria-hidden="true" />
          {code === "503" ? (
            <button
              type="button"
              onClick={checkServiceHealth}
              disabled={healthStatus === "checking"}
              className="font-mono text-[14px] text-[#2E3436] hover:text-[#2563EB] transition-colors cursor-pointer"
            >
              {preset.secondaryLabel}
            </button>
          ) : code === "429" ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="font-mono text-[14px] text-[#2E3436] hover:text-[#EA580C] transition-colors cursor-pointer"
            >
              {preset.secondaryLabel}
            </button>
          ) : (
            <Link
              href="/"
              className="font-mono text-[14px] text-[#2E3436] hover:text-[#1F1F1F] underline-offset-4 hover:underline transition-colors"
            >
              {preset.secondaryLabel}
            </Link>
          )}
          <span className="h-[2px] flex-1 bg-[#71717A]/50" aria-hidden="true" />
        </div>

        {pulseCount > 0 ? (
          <p className="mt-3 font-mono text-[11px] text-[#A1A1AA]">
            {code === "401"
              ? "Locked tight! Sign in to unlock."
              : code === "403"
                ? "Barrier active. Access restricted."
                : code === "429"
                  ? "Give the servers a quick breather."
                  : "Engineers are on it."}
          </p>
        ) : null}
      </section>
    </main>
  );
}

function PixelLockSvg({ accent }: { accent: string }) {
  return (
    <svg width="96" height="96" viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
      {/* Shackle */}
      <rect x="8" y="2" width="8" height="2" fill="#1F1F1F" />
      <rect x="6" y="4" width="2" height="6" fill="#1F1F1F" />
      <rect x="16" y="4" width="2" height="6" fill="#1F1F1F" />
      {/* Body */}
      <rect x="4" y="10" width="16" height="12" fill="#1F1F1F" />
      <rect x="6" y="12" width="12" height="8" fill={accent} />
      {/* Keyhole */}
      <rect x="11" y="14" width="2" height="2" fill="#FFFFFF" />
      <rect x="11" y="16" width="2" height="3" fill="#1F1F1F" />
    </svg>
  );
}

function PixelShieldSvg({ accent }: { accent: string }) {
  return (
    <svg width="96" height="96" viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
      {/* Outer shield */}
      <rect x="4" y="2" width="16" height="2" fill="#1F1F1F" />
      <rect x="3" y="4" width="18" height="10" fill="#1F1F1F" />
      <rect x="5" y="14" width="14" height="4" fill="#1F1F1F" />
      <rect x="7" y="18" width="10" height="2" fill="#1F1F1F" />
      <rect x="9" y="20" width="6" height="2" fill="#1F1F1F" />
      {/* Inner fill */}
      <rect x="5" y="4" width="14" height="10" fill={accent} />
      <rect x="7" y="14" width="10" height="4" fill={accent} />
      <rect x="9" y="18" width="6" height="2" fill={accent} />
      {/* Pixel X */}
      <rect x="8" y="7" width="2" height="2" fill="#FFFFFF" />
      <rect x="14" y="7" width="2" height="2" fill="#FFFFFF" />
      <rect x="10" y="9" width="4" height="2" fill="#FFFFFF" />
      <rect x="8" y="11" width="2" height="2" fill="#FFFFFF" />
      <rect x="14" y="11" width="2" height="2" fill="#FFFFFF" />
    </svg>
  );
}

function PixelHourglassSvg({ accent }: { accent: string }) {
  return (
    <svg width="96" height="96" viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
      {/* Frame top & bottom */}
      <rect x="4" y="2" width="16" height="2" fill="#1F1F1F" />
      <rect x="4" y="20" width="16" height="2" fill="#1F1F1F" />
      {/* Glass walls */}
      <rect x="6" y="4" width="2" height="4" fill="#1F1F1F" />
      <rect x="16" y="4" width="2" height="4" fill="#1F1F1F" />
      <rect x="8" y="8" width="2" height="2" fill="#1F1F1F" />
      <rect x="14" y="8" width="2" height="2" fill="#1F1F1F" />
      <rect x="10" y="10" width="4" height="4" fill="#1F1F1F" />
      <rect x="8" y="14" width="2" height="2" fill="#1F1F1F" />
      <rect x="14" y="14" width="2" height="2" fill="#1F1F1F" />
      <rect x="6" y="16" width="2" height="4" fill="#1F1F1F" />
      <rect x="16" y="16" width="2" height="4" fill="#1F1F1F" />
      {/* Sand */}
      <rect x="8" y="5" width="8" height="3" fill={accent} />
      <rect x="10" y="8" width="4" height="2" fill={accent} />
      <rect x="11" y="14" width="2" height="3" fill={accent} className="px-led-a" />
      <rect x="8" y="17" width="8" height="3" fill={accent} />
    </svg>
  );
}

function PixelServerSvg({ accent }: { accent: string }) {
  return (
    <svg width="96" height="96" viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
      {/* Rack body */}
      <rect x="4" y="2" width="16" height="20" fill="#1F1F1F" />
      {/* Top blade */}
      <rect x="6" y="4" width="12" height="4" fill="#E4E4E7" />
      <rect x="8" y="5" width="2" height="2" fill={accent} className="px-led-a" />
      <rect x="12" y="5" width="4" height="2" fill="#71717A" />
      {/* Middle blade */}
      <rect x="6" y="10" width="12" height="4" fill="#E4E4E7" />
      <rect x="8" y="11" width="2" height="2" fill="#F59E0B" className="px-led-b" />
      <rect x="12" y="11" width="4" height="2" fill="#71717A" />
      {/* Bottom blade */}
      <rect x="6" y="16" width="12" height="4" fill="#E4E4E7" />
      <rect x="8" y="17" width="2" height="2" fill="#22C55E" className="px-led-a" />
      <rect x="12" y="17" width="4" height="2" fill="#71717A" />
    </svg>
  );
}
