"use client";

import { useEffect, useRef, useState } from "react";

interface TaglineRevealProps {
  lines: string[];
  eyebrow?: string;
}

export function TaglineReveal({ lines, eyebrow }: TaglineRevealProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeCount, setActiveCount] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const lineWords = lines.map((line) => line.split(/\s+/).filter(Boolean));
  const totalWords = lineWords.reduce((sum, words) => sum + words.length, 0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) {
      setReducedMotion(true);
      setActiveCount(totalWords);
      return;
    }

    let rafId = 0;
    const computeProgress = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 800;
      // Trigger line moves from 82% down the viewport to 28% down the viewport
      const startY = viewportHeight * 0.82;
      const endY = viewportHeight * 0.28;
      const raw = (startY - rect.top) / Math.max(1, startY - endY + rect.height * 0.35);
      const clamped = Math.max(0, Math.min(1, raw));
      const nextCount = Math.round(clamped * totalWords);
      setActiveCount((prev) => (prev === nextCount ? prev : nextCount));
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(computeProgress);
    };

    computeProgress();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [totalWords]);

  let wordIndex = 0;

  return (
    <section
      ref={sectionRef}
      aria-label="Core promise"
      className="py-24 px-4"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[680px] text-center">
          {eyebrow && (
            <p className="caption-3 uppercase tracking-wider text-[#E8C547] mb-4">
              {eyebrow}
            </p>
          )}
          <h2 className="heading-2 text-[#FFFFFF]">
            {lineWords.map((words, lineIdx) => {
              const isFinalLine = lineIdx === lineWords.length - 1;
              return (
                <span key={lineIdx} className={`block ${isFinalLine ? "text-[#E8C547]" : "text-[#FFFFFF]"}`}>
                  {words.map((word, wIdx) => {
                    const current = wordIndex;
                    wordIndex += 1;
                    const isActive = reducedMotion || current < activeCount;
                    return (
                      <span
                        key={`${lineIdx}-${wIdx}`}
                        style={{
                          opacity: isActive ? 1 : 0.28,
                          transition: reducedMotion
                            ? "none"
                            : "opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)",
                        }}
                        className="inline-block mr-[0.26em] last:mr-0"
                      >
                        {word}
                      </span>
                    );
                  })}
                </span>
              );
            })}
          </h2>
        </div>
      </div>
    </section>
  );
}
