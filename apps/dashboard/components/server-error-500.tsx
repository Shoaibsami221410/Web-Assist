"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Silkscreen } from "next/font/google";
import Link from "next/link";

const silkscreen = Silkscreen({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

interface ServerError500Props {
  digest?: string;
  onRetry?: () => void;
  useAnchorHome?: boolean;
}

export function ServerError500({ digest, onRetry, useAnchorHome = false }: ServerError500Props) {
  const [jumping, setJumping] = useState(false);
  const [jumps, setJumps] = useState(0);
  const jumpingRef = useRef(false);

  const triggerJump = useCallback(() => {
    if (jumpingRef.current) return;
    jumpingRef.current = true;
    setJumping(true);
    setJumps((n) => n + 1);
    window.setTimeout(() => {
      jumpingRef.current = false;
      setJumping(false);
    }, 520);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.code === "ArrowUp") {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "TEXTAREA") return;
        event.preventDefault();
        triggerJump();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerJump]);

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    } else {
      window.location.reload();
    }
  };

  return (
    <main
      id="main-content"
      className="min-h-screen bg-[#FFFFFF] text-[#1F1F1F] px-4 py-12 flex flex-col items-center justify-center text-center selection:bg-[#EE2424] selection:text-[#FFFFFF]"
    >
      <style>{`
        @keyframes pxCloudDriftLeft {
          0%, 100% { transform: translate3d(0px, 0px, 0); }
          50% { transform: translate3d(14px, 0px, 0); }
        }
        @keyframes pxCloudDriftRight {
          0%, 100% { transform: translate3d(0px, 0px, 0); }
          50% { transform: translate3d(-14px, 0px, 0); }
        }
        @keyframes pxDinoLegA {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
        @keyframes pxDinoLegB {
          0%, 49% { opacity: 0; }
          50%, 100% { opacity: 1; }
        }
        @keyframes pxDinoBob {
          0%, 100% { transform: translate3d(0px, 0px, 0); }
          50% { transform: translate3d(0px, -2px, 0); }
        }
        @keyframes pxDinoJump {
          0% { transform: translate3d(0px, 0px, 0); }
          42% { transform: translate3d(0px, -44px, 0); }
          100% { transform: translate3d(0px, 0px, 0); }
        }
        @keyframes pxShockMarks {
          0%, 100% { transform: translate3d(0px, 0px, 0); opacity: 1; }
          50% { transform: translate3d(2px, -4px, 0); opacity: 0.72; }
        }
        @keyframes pxGlitchFloat {
          0%, 100% { transform: translate3d(0px, 0px, 0); }
          50% { transform: translate3d(-3px, -2px, 0); }
        }
        .px-cloud-l {
          animation: pxCloudDriftLeft 7s ease-in-out infinite;
          will-change: transform;
        }
        .px-cloud-r {
          animation: pxCloudDriftRight 8s ease-in-out infinite;
          will-change: transform;
        }
        .px-leg-a {
          animation: pxDinoLegA 0.34s steps(1, end) infinite;
        }
        .px-leg-b {
          opacity: 0;
          animation: pxDinoLegB 0.34s steps(1, end) infinite;
        }
        .px-dino-idle {
          animation: pxDinoBob 0.34s steps(2, end) infinite;
          will-change: transform;
        }
        .px-dino-jump {
          animation: pxDinoJump 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
          will-change: transform;
        }
        .px-shock {
          animation: pxShockMarks 1.2s steps(2, end) infinite;
          will-change: transform, opacity;
        }
        .px-glitch {
          animation: pxGlitchFloat 2.4s steps(2, end) infinite;
          will-change: transform;
        }
        .px-btn {
          box-shadow:
            0 -4px 0 0 #1F1F1F,
            0 4px 0 0 #1F1F1F,
            -4px 0 0 0 #1F1F1F,
            4px 0 0 0 #1F1F1F,
            inset 0 -4px 0 0 #C41919;
        }
        .px-btn:hover {
          background-color: #DC1D1D;
        }
        .px-btn:active {
          transform: translateY(2px);
          box-shadow:
            0 -4px 0 0 #1F1F1F,
            0 4px 0 0 #1F1F1F,
            -4px 0 0 0 #1F1F1F,
            4px 0 0 0 #1F1F1F,
            inset 0 -2px 0 0 #9F1212;
        }
        @media (prefers-reduced-motion: reduce) {
          .px-cloud-l, .px-cloud-r, .px-leg-a, .px-leg-b, .px-dino-idle, .px-shock, .px-glitch {
            animation: none !important;
          }
          .px-leg-a { opacity: 1 !important; }
          .px-leg-b { opacity: 0 !important; }
        }
      `}</style>

      <section
        role="alert"
        aria-labelledby="error-500-heading"
        className="w-full max-w-[780px] flex flex-col items-center"
      >
        {/* Interactive Pixel-Art 500 + T-Rex Desert Scene */}
        <div
          onClick={triggerJump}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              triggerJump();
            }
          }}
          aria-label="500 pixel art dinosaur scene. Click or press Space to make the dinosaur jump."
          className="w-full max-w-[680px] cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EE2424] rounded-lg"
        >
          <svg
            viewBox="0 0 680 230"
            className="w-full h-auto block"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            {/* Left pixel cloud */}
            <g className="px-cloud-l">
              <rect x="64" y="64" width="16" height="6" fill="#A1A1AA" />
              <rect x="52" y="70" width="40" height="6" fill="#A1A1AA" />
              <rect x="40" y="76" width="60" height="6" fill="#A1A1AA" />
              <rect x="34" y="82" width="76" height="12" fill="#A1A1AA" />
              <rect x="64" y="70" width="16" height="6" fill="#FFFFFF" />
              <rect x="56" y="76" width="32" height="12" fill="#FFFFFF" />
              <rect x="86" y="82" width="18" height="6" fill="#FFFFFF" />
            </g>

            {/* Right pixel cloud */}
            <g className="px-cloud-r">
              <rect x="594" y="70" width="22" height="6" fill="#A1A1AA" />
              <rect x="582" y="76" width="44" height="6" fill="#A1A1AA" />
              <rect x="572" y="82" width="64" height="6" fill="#A1A1AA" />
              <rect x="564" y="88" width="76" height="12" fill="#A1A1AA" />
              <rect x="594" y="76" width="22" height="6" fill="#FFFFFF" />
              <rect x="584" y="82" width="40" height="12" fill="#FFFFFF" />
              <rect x="622" y="88" width="12" height="6" fill="#FFFFFF" />
            </g>

            {/* === PIXELATED RED "500" WITH CORAL SHADOW === */}
            {/* Soft pink/coral shadow layer (+6px X, +6px Y) */}
            <g fill="#FCA5A5">
              {/* Shadow 5 */}
              <rect x="172" y="42" width="78" height="18" />
              <rect x="172" y="60" width="24" height="36" />
              <rect x="172" y="96" width="72" height="18" />
              <rect x="232" y="108" width="24" height="48" />
              <rect x="172" y="150" width="72" height="18" />
              <rect x="160" y="138" width="24" height="18" />

              {/* Shadow middle 0 */}
              <rect x="306" y="42" width="54" height="18" />
              <rect x="294" y="54" width="24" height="102" />
              <rect x="354" y="54" width="24" height="102" />
              <rect x="306" y="150" width="54" height="18" />

              {/* Shadow right 0 */}
              <rect x="424" y="42" width="54" height="18" />
              <rect x="412" y="54" width="24" height="102" />
              <rect x="472" y="54" width="24" height="102" />
              <rect x="424" y="150" width="54" height="18" />
            </g>

            {/* Primary Red "500" */}
            <g fill="#EE2424">
              {/* Digit 5 */}
              <rect x="166" y="36" width="78" height="18" />
              <rect x="166" y="54" width="24" height="36" />
              <rect x="166" y="90" width="72" height="18" />
              <rect x="226" y="102" width="24" height="48" />
              <rect x="166" y="144" width="72" height="18" />
              <rect x="154" y="132" width="24" height="18" />

              {/* Digit 0 (middle) */}
              <rect x="300" y="36" width="54" height="18" />
              <rect x="288" y="48" width="24" height="102" />
              <rect x="348" y="48" width="24" height="102" />
              <rect x="300" y="144" width="54" height="18" />

              {/* Digit 0 (right) */}
              <rect x="418" y="36" width="54" height="18" />
              <rect x="406" y="48" width="24" height="102" />
              <rect x="466" y="48" width="24" height="102" />
              <rect x="418" y="144" width="54" height="18" />
            </g>

            {/* Floating pixel glitch fragments */}
            <g className="px-glitch">
              <rect x="142" y="88" width="12" height="10" fill="#EE2424" />
              <rect x="156" y="62" width="10" height="8" fill="#EE2424" />
              <rect x="490" y="76" width="18" height="8" fill="#EE2424" />
              <rect x="506" y="64" width="10" height="8" fill="#FCA5A5" />
              <rect x="508" y="86" width="8" height="8" fill="#FCA5A5" />
            </g>

            {/* Startled "!!" pixel marks above dino */}
            <g className="px-shock" fill="#1F1F1F">
              <polygon points="366,18 378,18 374,40 368,40" />
              <rect x="369" y="44" width="6" height="6" />
              <polygon points="388,26 398,30 386,48 380,45" />
              <rect x="378" y="50" width="6" height="6" />
            </g>

            {/* Left pixel cactus */}
            <g fill="#1F1F1F">
              <rect x="74" y="142" width="10" height="64" />
              <rect x="76" y="138" width="6" height="4" />
              {/* Left arm */}
              <rect x="58" y="156" width="8" height="22" />
              <rect x="60" y="152" width="4" height="4" />
              <rect x="62" y="172" width="14" height="8" />
              {/* Right arm */}
              <rect x="92" y="152" width="8" height="24" />
              <rect x="94" y="148" width="4" height="4" />
              <rect x="82" y="170" width="14" height="8" />
              {/* Tiny grass tuft */}
              <rect x="108" y="196" width="4" height="10" />
              <rect x="114" y="192" width="4" height="14" />
              <rect x="120" y="198" width="4" height="8" />
            </g>

            {/* Right pixel cactus */}
            <g fill="#1F1F1F">
              <rect x="546" y="132" width="10" height="74" />
              <rect x="548" y="128" width="6" height="4" />
              {/* Left arm */}
              <rect x="530" y="152" width="8" height="24" />
              <rect x="532" y="148" width="4" height="4" />
              <rect x="534" y="170" width="14" height="8" />
              {/* Right arm */}
              <rect x="564" y="146" width="8" height="26" />
              <rect x="566" y="142" width="4" height="4" />
              <rect x="554" y="166" width="14" height="8" />
              {/* Tiny grass tuft */}
              <rect x="584" y="198" width="4" height="8" />
              <rect x="590" y="192" width="4" height="14" />
              <rect x="596" y="198" width="4" height="8" />
            </g>

            {/* Pixelated desert horizon line + bumps */}
            <g fill="#1F1F1F">
              <rect x="16" y="204" width="14" height="4" />
              <rect x="36" y="204" width="26" height="4" />
              <rect x="68" y="204" width="54" height="4" />
              <rect x="130" y="204" width="28" height="4" />
              <rect x="164" y="204" width="16" height="4" />
              <rect x="188" y="204" width="48" height="4" />
              <rect x="242" y="204" width="18" height="4" />
              {/* Small desert bump */}
              <rect x="252" y="200" width="12" height="4" />
              <rect x="256" y="196" width="6" height="4" />
              <rect x="266" y="204" width="12" height="4" />
              <rect x="286" y="204" width="104" height="4" />
              {/* Small bump right of dino */}
              <rect x="386" y="200" width="10" height="4" />
              <rect x="390" y="196" width="6" height="4" />
              <rect x="400" y="204" width="42" height="4" />
              <rect x="448" y="204" width="16" height="4" />
              <rect x="470" y="204" width="54" height="4" />
              <rect x="530" y="204" width="76" height="4" />
              <rect x="614" y="204" width="20" height="4" />
              <rect x="640" y="204" width="24" height="4" />
              {/* Subtle ground pebbles */}
              <rect x="148" y="212" width="8" height="3" fill="#71717A" />
              <rect x="274" y="214" width="6" height="3" fill="#71717A" />
              <rect x="436" y="212" width="10" height="3" fill="#71717A" />
              <rect x="520" y="214" width="6" height="3" fill="#71717A" />
            </g>

            {/* Dino shadow on ground */}
            <rect
              x="312"
              y="209"
              width={jumping ? 26 : 44}
              height="4"
              fill="#A1A1AA"
              opacity={jumping ? 0.45 : 0.85}
            />

            {/* === PIXEL T-REX DINO (REACTIVE JUMP + RUN CYCLE) === */}
            <g className={jumping ? "px-dino-jump" : "px-dino-idle"}>
              {/* Head */}
              <rect x="334" y="92" width="38" height="24" fill="#1F1F1F" />
              <rect x="338" y="88" width="30" height="4" fill="#1F1F1F" />
              <rect x="372" y="96" width="6" height="16" fill="#1F1F1F" />
              {/* Eye */}
              <rect x="344" y="96" width="6" height="6" fill="#FFFFFF" />
              {/* Open mouth & jaw */}
              <rect x="354" y="116" width="20" height="6" fill="#FFFFFF" />
              <rect x="334" y="116" width="20" height="10" fill="#1F1F1F" />
              <rect x="348" y="122" width="22" height="6" fill="#1F1F1F" />

              {/* Neck & Torso */}
              <rect x="328" y="122" width="22" height="14" fill="#1F1F1F" />
              <rect x="318" y="132" width="36" height="20" fill="#1F1F1F" />
              <rect x="310" y="142" width="42" height="26" fill="#1F1F1F" />
              <rect x="304" y="152" width="44" height="22" fill="#1F1F1F" />
              <rect x="310" y="172" width="32" height="8" fill="#1F1F1F" />

              {/* Tiny front arm */}
              <rect x="352" y="142" width="10" height="6" fill="#1F1F1F" />
              <rect x="358" y="146" width="4" height="6" fill="#1F1F1F" />

              {/* Tail */}
              <rect x="296" y="146" width="12" height="20" fill="#1F1F1F" />
              <rect x="288" y="138" width="10" height="22" fill="#1F1F1F" />
              <rect x="282" y="128" width="8" height="22" fill="#1F1F1F" />
              <rect x="280" y="122" width="6" height="10" fill="#1F1F1F" />

              {/* Running Leg Frame A */}
              <g className="px-leg-a" fill="#1F1F1F">
                {/* Back leg down */}
                <rect x="312" y="180" width="10" height="20" />
                <rect x="312" y="198" width="16" height="6" />
                {/* Front leg tucked up */}
                <rect x="332" y="180" width="10" height="10" />
                <rect x="336" y="188" width="12" height="6" />
              </g>

              {/* Running Leg Frame B */}
              <g className="px-leg-b" fill="#1F1F1F">
                {/* Back leg tucked up */}
                <rect x="312" y="180" width="10" height="10" />
                <rect x="316" y="188" width="12" height="6" />
                {/* Front leg down */}
                <rect x="332" y="180" width="10" height="20" />
                <rect x="332" y="198" width="16" height="6" />
              </g>
            </g>
          </svg>
        </div>

        {/* Heading & Friendly Copy */}
        <h1
          id="error-500-heading"
          className={`${silkscreen.className} mt-4 text-[26px] sm:text-[36px] font-bold tracking-tight text-[#EE2424] leading-tight`}
        >
          Internal Server Error
        </h1>

        <p className="mt-4 font-mono text-[15px] sm:text-[17px] leading-relaxed text-[#2E3436]">
          Oops! Something went wrong on our end.
        </p>
        <p className="mt-1 font-mono text-[15px] sm:text-[17px] leading-relaxed text-[#2E3436] inline-flex items-center justify-center gap-2 flex-wrap">
          <span>Don&apos;t worry, it&apos;s not your fault!</span>
          <svg
            width="20"
            height="20"
            viewBox="0 0 16 16"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="inline-block shrink-0"
          >
            <rect x="4" y="1" width="8" height="2" fill="#2E3436" />
            <rect x="2" y="3" width="2" height="2" fill="#2E3436" />
            <rect x="12" y="3" width="2" height="2" fill="#2E3436" />
            <rect x="1" y="5" width="2" height="6" fill="#2E3436" />
            <rect x="13" y="5" width="2" height="6" fill="#2E3436" />
            <rect x="2" y="11" width="2" height="2" fill="#2E3436" />
            <rect x="12" y="11" width="2" height="2" fill="#2E3436" />
            <rect x="4" y="13" width="8" height="2" fill="#2E3436" />
            <rect x="5" y="6" width="2" height="2" fill="#2E3436" />
            <rect x="9" y="6" width="2" height="2" fill="#2E3436" />
            <rect x="5" y="10" width="6" height="1.5" fill="#2E3436" />
            <rect x="4" y="9" width="1.5" height="1.5" fill="#2E3436" />
            <rect x="10.5" y="9" width="1.5" height="1.5" fill="#2E3436" />
          </svg>
        </p>

        {digest ? (
          <p className="mt-3 font-mono text-[12px] text-[#71717A]">Reference: {digest}</p>
        ) : null}

        {/* Pixel-Bordered Red "Go Home" CTA */}
        <div className="mt-8">
          {useAnchorHome ? (
            <a
              href="/"
              className={`${silkscreen.className} px-btn inline-flex items-center justify-center gap-3 bg-[#EE2424] px-7 py-3 text-[15px] sm:text-[16px] font-bold text-[#FFFFFF] transition-transform duration-100`}
            >
              <PixelHomeIcon />
              <span>Go Home</span>
            </a>
          ) : (
            <Link
              href="/"
              className={`${silkscreen.className} px-btn inline-flex items-center justify-center gap-3 bg-[#EE2424] px-7 py-3 text-[15px] sm:text-[16px] font-bold text-[#FFFFFF] transition-transform duration-100`}
            >
              <PixelHomeIcon />
              <span>Go Home</span>
            </Link>
          )}
        </div>

        {/* Bottom Divider with Interactive "Try again" */}
        <div className="mt-9 flex w-full max-w-[380px] items-center justify-center gap-4">
          <span className="h-[2px] flex-1 bg-[#71717A]/60" aria-hidden="true" />
          <button
            type="button"
            onClick={handleRetry}
            className="font-mono text-[14px] text-[#2E3436] hover:text-[#EE2424] transition-colors cursor-pointer"
          >
            Try again later
          </button>
          <span className="h-[2px] flex-1 bg-[#71717A]/60" aria-hidden="true" />
        </div>

        {/* Subtle interactive hint */}
        <p className="mt-4 font-mono text-[11px] text-[#A1A1AA]">
          {jumps > 0
            ? `Dino jumps: ${jumps} · Press Space or click dino`
            : "Tip: Press Space or click the dino to jump"}
        </p>
      </section>
    </main>
  );
}

function PixelHomeIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="7" y="1" width="2" height="2" fill="#FFFFFF" />
      <rect x="5" y="3" width="6" height="2" fill="#FFFFFF" />
      <rect x="3" y="5" width="10" height="2" fill="#FFFFFF" />
      <rect x="1" y="7" width="14" height="2" fill="#FFFFFF" />
      <rect x="3" y="9" width="10" height="6" fill="#FFFFFF" />
      <rect x="6" y="11" width="4" height="4" fill="#EE2424" />
    </svg>
  );
}
