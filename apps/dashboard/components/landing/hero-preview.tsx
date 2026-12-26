"use client";

import { useState } from "react";
import {
  ChatCircleDots,
  CheckCircle,
  FileText,
  Play,
  ShieldCheck,
  UserSwitch,
} from "@phosphor-icons/react";

interface Scenario {
  id: string;
  label: string;
  languageTag: string;
  question: string;
  reply: string;
  sourceTitle: string | null;
  confidenceLabel: string;
  handover: boolean;
}

const scenarios: Scenario[] = [
  {
    id: "banglish",
    label: "Banglish delivery",
    languageTag: "Banglish detected",
    question: "Delivery charge outside Dhaka koto?",
    reply:
      "Delivery outside Dhaka costs 120 taka and usually arrives within 3 to 5 working days through our courier partner.",
    sourceTitle: "Delivery and Payment",
    confidenceLabel: "Grounded in policy",
    handover: false,
  },
  {
    id: "returns",
    label: "Return rules",
    languageTag: "English detected",
    question: "Can I exchange a panjabi if the size does not fit?",
    reply:
      "You can return or exchange unused items with tags within 7 days of delivery. Contact support with your order number and a courier will collect the item.",
    sourceTitle: "Returns and Exchanges",
    confidenceLabel: "Grounded in policy",
    handover: false,
  },
  {
    id: "fallback",
    label: "Missing stock",
    languageTag: "Strict fallback",
    question: "Is the blue panjabi available in XL right now?",
    reply:
      "I cannot check live stock availability. Would you like to connect with our team so someone can confirm your size?",
    sourceTitle: null,
    confidenceLabel: "No live stock guess",
    handover: true,
  },
];

export function HeroPreview({
  demoPublicKey,
  previewEnabled,
}: {
  demoPublicKey: string;
  previewEnabled: boolean;
}) {
  const [activeId, setActiveId] = useState<string>(scenarios[0]!.id);
  const [widgetMessage, setWidgetMessage] = useState("");
  const active = scenarios.find((item) => item.id === activeId) ?? scenarios[0]!;

  function launchLiveWidget() {
    setWidgetMessage("");
    const existing = Array.from(document.querySelectorAll<HTMLElement>("[data-webassist-widget]")).find(
      (node) => node.dataset.webassistWidget === demoPublicKey,
    );
    if (existing) {
      const panel = existing.shadowRoot?.querySelector<HTMLElement>(".panel");
      if (panel?.hidden) existing.shadowRoot?.querySelector<HTMLButtonElement>(".launcher")?.click();
      return;
    }

    const script = document.createElement("script");
    script.src = `${window.location.origin}/widget.js?v=${Date.now()}`;
    script.dataset.websiteKey = demoPublicKey;
    script.onload = () => {
      Array.from(document.querySelectorAll<HTMLElement>("[data-webassist-widget]"))
        .find((node) => node.dataset.webassistWidget === demoPublicKey)
        ?.shadowRoot?.querySelector<HTMLButtonElement>(".launcher")
        ?.click();
    };
    script.onerror = () => {
      setWidgetMessage("Widget preview failed to load. Check that the local server is running.");
    };
    document.body.append(script);
  }

  return (
    <div className="mx-auto mt-12 w-full max-w-[880px] rounded-3xl border border-[#313131] bg-[#181818] p-4 sm:p-6">
      {/* Top chrome bar — nested radius: 24px - 16px = 8px (rounded-lg) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 mr-1" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#313131]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#313131]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#313131]" />
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E8C547] bg-[#E8C547] text-[#000000]">
            <ChatCircleDots size={16} weight="fill" aria-hidden="true" />
          </span>
          <div className="min-w-0 text-left">
            <p className="title-4 text-[#FFFFFF] truncate">Support Desk · Dhaka Threads</p>
            <p className="caption-5 font-mono text-[#A1A1AA]">dhakathreads.example</p>
          </div>
        </div>

        {/* Scenario switcher: outer rounded-xl (12px) with p-1 (4px) -> inner buttons rounded-lg (8px) */}
        <div
          role="tablist"
          aria-label="Preview visitor questions"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#313131] bg-[#181818] p-1"
        >
          {scenarios.map((scenario) => {
            const selected = scenario.id === active.id;
            return (
              <button
                key={scenario.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveId(scenario.id)}
                className={`button-xsm rounded-lg px-3 py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                  selected
                    ? "bg-[#E8C547] text-[#000000]"
                    : "bg-transparent text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
                }`}
              >
                {scenario.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation preview surface */}
      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
        <div
          role="tabpanel"
          className="flex flex-col justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 text-left"
        >
          <div className="flex flex-col gap-3">
            <div className="self-end max-w-[88%] rounded-xl border border-[#FFFFFF] bg-[#FFFFFF] px-3 py-2 text-[#000000]">
              <p className="caption-4 text-[#52525B]">Visitor</p>
              <p className="body-6 mt-1 text-[#000000]">{active.question}</p>
            </div>

            <div className="self-start max-w-[92%] rounded-xl border border-[#313131] bg-[#181818] px-3 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="caption-3 text-[#FFFFFF]">Support Desk · AI assistant</span>
                <span className="caption-5 rounded-md border border-[#E8C547]/40 bg-[#131209] px-2 py-0.5 text-[#E8C547]">
                  {active.languageTag}
                </span>
              </div>
              <p className="body-6 mt-2 text-[#E4E4E7]">{active.reply}</p>

              {active.sourceTitle ? (
                <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#313131] bg-[#1F1F1F] px-2 py-1">
                  <FileText size={14} weight="regular" aria-hidden="true" className="text-[#E8C547]" />
                  <span className="caption-4 text-[#E4E4E7]">Source: {active.sourceTitle}</span>
                </div>
              ) : null}

              {active.handover ? (
                <div className="mt-3">
                  <span className="inline-flex items-center gap-2 rounded-lg border border-[#E8C547]/50 bg-[#131209] px-3 py-2 caption-3 text-[#E8C547]">
                    <UserSwitch size={14} weight="regular" aria-hidden="true" />
                    Connect with a person
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#313131] pt-3">
            <span className="caption-5 text-[#A1A1AA] font-mono">
              tenant: dhakathreads.example
            </span>
            {previewEnabled ? (
              <button
                type="button"
                onClick={launchLiveWidget}
                className="btn-secondary button-xsm"
              >
                <Play size={12} weight="fill" aria-hidden="true" />
                Try live floating widget
              </button>
            ) : null}
          </div>
          {widgetMessage ? (
            <p role="alert" className="caption-4 text-[#F87171]">
              {widgetMessage}
            </p>
          ) : null}
        </div>

        {/* Retrieval transparency panel */}
        <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 text-left">
          <div>
            <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Retrieval check</p>
            <div className="mt-3 flex items-center gap-2">
              {active.handover ? (
                <ShieldCheck size={18} weight="fill" aria-hidden="true" className="text-[#E8C547]" />
              ) : (
                <CheckCircle size={18} weight="fill" aria-hidden="true" className="text-[#34D399]" />
              )}
              <span className="title-4 text-[#FFFFFF]">{active.confidenceLabel}</span>
            </div>
            <p className="caption-2 mt-2 text-[#A1A1AA]">
              {active.handover
                ? "Evidence threshold was not met. The assistant withheld guesses and logged the question for your Teach queue."
                : "Hybrid vector and keyword search matched this chunk inside the tenant boundary before streaming the reply."}
            </p>
          </div>

          <dl className="grid gap-2 border-t border-[#313131] pt-3 m-0">
            <div className="flex items-center justify-between gap-2">
              <dt className="caption-5 text-[#A1A1AA]">Isolation</dt>
              <dd className="caption-4 font-mono text-[#34D399] m-0">RLS + org filter</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="caption-5 text-[#A1A1AA]">Delivery</dt>
              <dd className="caption-4 font-mono text-[#FFFFFF] m-0">SSE stream</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="caption-5 text-[#A1A1AA]">Embed shell</dt>
              <dd className="caption-4 font-mono text-[#E8C547] m-0">Shadow DOM</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
