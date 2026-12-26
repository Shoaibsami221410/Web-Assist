"use client";

import { useState } from "react";
import { Plus } from "@phosphor-icons/react";

export interface FaqItem {
  question: string;
  answer: string;
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="grid gap-3">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        const panelId = `faq-panel-${index}`;
        return (
          <div
            key={item.question}
            className={`rounded-2xl border bg-[#181818] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? "border-[#E8C547]/70" : "border-[#313131] hover:border-[#52525b]"
            }`}
          >
            <h3 className="m-0">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
                className="flex w-full items-center justify-between gap-4 rounded-2xl p-4 sm:p-6 text-left text-[#FFFFFF]"
              >
                <span className="title-3 text-[#FFFFFF]">{item.question}</span>
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen
                      ? "border-[#E8C547] bg-[#E8C547] text-[#000000]"
                      : "border-[#313131] bg-[#1F1F1F] text-[#A1A1AA]"
                  }`}
                  style={{ transform: isOpen ? "rotate(45deg)" : "rotate(0deg)" }}
                >
                  <Plus size={16} weight="bold" />
                </span>
              </button>
            </h3>
            {isOpen ? (
              <div id={panelId} className="px-4 pb-4 sm:px-6 sm:pb-6">
                <p className="body-6 text-[#A1A1AA]">{item.answer}</p>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
