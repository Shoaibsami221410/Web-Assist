"use client";

import { useState } from "react";
import type { LauncherIcon, Website, WidgetSettings, WidgetTheme } from "@webassist/types";
import {
  ArrowUpRight,
  ChatCircleDots,
  Check,
  FloppyDisk,
  Headset,
  Play,
  Plus,
  Robot,
  Sparkle,
  Storefront,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";

interface CustomizerErrors {
  assistantName?: string;
  businessName?: string;
  brandColor?: string;
  fallbackMessage?: string;
  newQuestion?: string;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="caption-5 flex items-center gap-1.5 text-[#F87171]">
      <WarningCircle size={13} weight="fill" aria-hidden="true" className="shrink-0" />
      <span>{message}</span>
    </p>
  );
}

const COLOR_SWATCHES = [
  { hex: "#E8C547", name: "Champagne" },
  { hex: "#18181B", name: "Obsidian" },
  { hex: "#0E5C4A", name: "Forest" },
  { hex: "#C8553D", name: "Terracotta" },
  { hex: "#2563EB", name: "Cobalt" },
  { hex: "#FFFFFF", name: "Ivory" },
];

const ICON_OPTIONS: { id: LauncherIcon; label: string; Icon: typeof ChatCircleDots }[] = [
  { id: "chat", label: "Chat", Icon: ChatCircleDots },
  { id: "sparkle", label: "Sparkle", Icon: Sparkle },
  { id: "headset", label: "Support", Icon: Headset },
  { id: "robot", label: "Bot", Icon: Robot },
  { id: "store", label: "Store", Icon: Storefront },
];

const THEME_OPTIONS: { id: WidgetTheme; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

function contrastInk(hex: string): string {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "e8c547";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? "#09090B" : "#FFFFFF";
}

function normalizeSettings(s: WidgetSettings): Required<WidgetSettings> {
  return {
    ...s,
    launcherLabel: s.launcherLabel ?? "",
    launcherSubtext: s.launcherSubtext ?? "Replies in seconds",
    launcherIcon: s.launcherIcon ?? "chat",
    widgetTheme: s.widgetTheme ?? "auto",
  };
}

export function WidgetCustomizer({
  websites,
  previewEnabled = false,
}: {
  websites: Pick<Website, "id" | "domain" | "publicKey" | "settings">[];
  previewEnabled?: boolean;
}) {
  const [selectedId, setSelectedId] = useState(websites[0]?.id ?? "");
  const [siteMap, setSiteMap] = useState<Record<string, Required<WidgetSettings>>>(() => {
    const initial: Record<string, Required<WidgetSettings>> = {};
    websites.forEach((site) => {
      initial[site.id] = normalizeSettings(site.settings);
    });
    return initial;
  });
  const [newQuestion, setNewQuestion] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<CustomizerErrors>({});

  const activeSite = websites.find((w) => w.id === selectedId) ?? websites[0];
  if (!activeSite) return null;

  const settings = siteMap[activeSite.id] ?? normalizeSettings(activeSite.settings);

  function clearFieldError(field: keyof CustomizerErrors) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  }

  function updateField<K extends keyof Required<WidgetSettings>>(key: K, value: Required<WidgetSettings>[K]) {
    setSavedNotice("");
    setError("");
    if (key === "assistantName" || key === "businessName" || key === "brandColor" || key === "fallbackMessage") {
      clearFieldError(key);
    }
    setSiteMap((current) => ({
      ...current,
      [activeSite!.id]: {
        ...(current[activeSite!.id] ?? normalizeSettings(activeSite!.settings)),
        [key]: value,
      },
    }));
  }

  function addSuggestedQuestion() {
    const trimmed = newQuestion.trim();
    if (!trimmed) {
      setFieldErrors((current) => ({ ...current, newQuestion: "Enter a quick question before clicking Add." }));
      return;
    }
    if (settings.suggestedQuestions.length >= 4) return;
    if (settings.suggestedQuestions.some((q) => q.toLowerCase() === trimmed.toLowerCase())) {
      setFieldErrors((current) => ({ ...current, newQuestion: "This quick question is already in your list." }));
      return;
    }
    clearFieldError("newQuestion");
    updateField("suggestedQuestions", [...settings.suggestedQuestions, trimmed]);
    setNewQuestion("");
  }

  function removeSuggestedQuestion(index: number) {
    updateField(
      "suggestedQuestions",
      settings.suggestedQuestions.filter((_, i) => i !== index),
    );
  }

  async function saveChanges(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: CustomizerErrors = {};
    if (!settings.assistantName.trim()) {
      nextErrors.assistantName = "Enter a name for your assistant.";
    }
    if (!settings.businessName.trim()) {
      nextErrors.businessName = "Enter your business name.";
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(settings.brandColor.trim())) {
      nextErrors.brandColor = "Use a 6 character hex color such as #E8C547.";
    }
    if (!settings.fallbackMessage.trim()) {
      nextErrors.fallbackMessage = "Enter a fallback message for when an answer is not found.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Review the highlighted fields before saving.");
      return;
    }

    setSaving(true);
    setError("");
    setFieldErrors({});
    setSavedNotice("");
    try {
      const response = await fetch(`/api/websites/${encodeURIComponent(activeSite!.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Customization could not be saved.");
      setSiteMap((current) => ({
        ...current,
        [activeSite!.id]: normalizeSettings(result.website.settings),
      }));
      setSavedNotice("Saved. Your embedded widget now reflects these settings.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Customization could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function previewLiveWidget() {
    if (!activeSite) return;
    // Always unmount any existing widget and clear stored tab theme so saved theme & settings take effect immediately
    document.querySelectorAll("[data-webassist-widget]").forEach((node) => node.remove());
    try {
      sessionStorage.removeItem(`webassist:${activeSite.publicKey}:theme`);
    } catch {
      /* ignore */
    }
    const script = document.createElement("script");
    script.src = `${window.location.origin}/widget.js?v=${Date.now()}`;
    script.dataset.websiteKey = activeSite.publicKey;
    script.onload = () => {
      Array.from(document.querySelectorAll<HTMLElement>("[data-webassist-widget]"))
        .find((node) => node.dataset.webassistWidget === activeSite.publicKey)
        ?.shadowRoot?.querySelector<HTMLButtonElement>(".launcher")
        ?.click();
    };
    document.body.append(script);
  }

  const ActiveIcon = ICON_OPTIONS.find((item) => item.id === settings.launcherIcon)?.Icon ?? ChatCircleDots;
  const brandColor = /^#[0-9a-fA-F]{6}$/.test(settings.brandColor) ? settings.brandColor : "#E8C547";
  const onBrand = contrastInk(brandColor);
  const previewIsLight = settings.widgetTheme === "light";
  const effectiveLauncherLabel = settings.launcherLabel.trim() || `Ask ${settings.assistantName || "Assistant"}`;
  const effectiveSubtext = settings.launcherSubtext.trim();
  const initialLetter = (settings.assistantName.trim().charAt(0) || "S").toUpperCase();

  return (
    <section id="customize" aria-labelledby="customize-heading" className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Assistant studio</p>
          <h2 id="customize-heading" className="heading-5 mt-2 text-[#FFFFFF]">
            Customize your assistant and widget
          </h2>
          <p className="body-6 mt-1 text-[#A1A1AA]">
            Set your own chatbot name, launcher text, icon, brand color, theme, and behavior for each website.
          </p>
        </div>

        {websites.length > 1 ? (
          <div className="flex items-center gap-2">
            <label htmlFor="customizer-site" className="caption-4 text-[#A1A1AA]">
              Website
            </label>
            <select
              id="customizer-site"
              value={activeSite.id}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setSavedNotice("");
                setError("");
                setFieldErrors({});
              }}
              className="field-input body-6 w-auto"
            >
              {websites.map((site) => (
                <option key={site.id} value={site.id} className="bg-[#181818] text-[#FFFFFF]">
                  {site.domain}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span className="caption-4 font-mono rounded-lg border border-[#313131] bg-[#181818] px-3 py-2 text-[#A1A1AA]">
            {activeSite.domain}
          </span>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)] items-start">
        {/* Left: Full customization controls */}
        <form
          onSubmit={saveChanges}
          noValidate
          className="rounded-3xl border border-[#313131] bg-[#181818] p-6 grid gap-6"
        >
          {/* Identity */}
          <div className="grid gap-4">
            <p className="title-4 text-[#FFFFFF]">Identity and copy</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <label htmlFor="assistant-name" className="caption-4 text-[#A1A1AA]">
                  Assistant name
                </label>
                <input
                  id="assistant-name"
                  type="text"
                  maxLength={40}
                  required
                  value={settings.assistantName}
                  onChange={(event) => updateField("assistantName", event.target.value)}
                  placeholder="Support Desk"
                  aria-invalid={Boolean(fieldErrors.assistantName)}
                  aria-describedby={fieldErrors.assistantName ? "assistant-name-error" : undefined}
                  className="field-input body-6"
                />
                <FieldError id="assistant-name-error" message={fieldErrors.assistantName} />
              </div>

              <div className="grid gap-2">
                <label htmlFor="business-name" className="caption-4 text-[#A1A1AA]">
                  Business name
                </label>
                <input
                  id="business-name"
                  type="text"
                  maxLength={80}
                  required
                  value={settings.businessName}
                  onChange={(event) => updateField("businessName", event.target.value)}
                  placeholder="Your store name"
                  aria-invalid={Boolean(fieldErrors.businessName)}
                  aria-describedby={fieldErrors.businessName ? "business-name-error" : undefined}
                  className="field-input body-6"
                />
                <FieldError id="business-name-error" message={fieldErrors.businessName} />
              </div>

              <div className="grid gap-2">
                <label htmlFor="launcher-label" className="caption-4 text-[#A1A1AA]">
                  Launcher button text
                </label>
                <input
                  id="launcher-label"
                  type="text"
                  maxLength={36}
                  value={settings.launcherLabel}
                  onChange={(event) => updateField("launcherLabel", event.target.value)}
                  placeholder={`Ask ${settings.assistantName || "us"}`}
                  className="field-input body-6"
                />
              </div>

              <div className="grid gap-2">
                <label htmlFor="launcher-subtext" className="caption-4 text-[#A1A1AA]">
                  Launcher subtitle (optional)
                </label>
                <input
                  id="launcher-subtext"
                  type="text"
                  maxLength={48}
                  value={settings.launcherSubtext}
                  onChange={(event) => updateField("launcherSubtext", event.target.value)}
                  placeholder="Replies in seconds"
                  className="field-input body-6"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <label htmlFor="welcome-message" className="caption-4 text-[#A1A1AA]">
                Welcome message
              </label>
              <textarea
                id="welcome-message"
                rows={2}
                maxLength={300}
                value={settings.welcomeMessage}
                onChange={(event) => updateField("welcomeMessage", event.target.value)}
                placeholder="Write the greeting visitors see when they open your chat."
                className="field-input body-6 resize-y"
              />
            </div>
          </div>

          {/* Appearance & Theme */}
          <div className="grid gap-4 border-t border-[#313131] pt-6">
            <p className="title-4 text-[#FFFFFF]">Theme, color, and icon</p>

            {/* Brand color swatches + picker */}
            <div className="grid gap-2">
              <label htmlFor="brand-hex" className="caption-4 text-[#A1A1AA]">
                Brand accent color
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_SWATCHES.map((swatch) => {
                  const selected = settings.brandColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => updateField("brandColor", swatch.hex)}
                      aria-label={`Select ${swatch.name} color`}
                      aria-pressed={selected}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95] ${
                        selected ? "border-[#FFFFFF] scale-105" : "border-[#313131] hover:border-[#A1A1AA]"
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {selected ? (
                        <Check size={14} weight="bold" style={{ color: contrastInk(swatch.hex) }} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}

                <label className="flex h-9 items-center gap-2 rounded-lg border border-[#313131] bg-[#1F1F1F] px-2 cursor-pointer">
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(event) => updateField("brandColor", event.target.value.toUpperCase())}
                    aria-label="Pick custom color"
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="caption-5 text-[#A1A1AA]">Custom</span>
                </label>

                <input
                  id="brand-hex"
                  type="text"
                  maxLength={7}
                  value={settings.brandColor}
                  onChange={(event) => updateField("brandColor", event.target.value)}
                  aria-invalid={Boolean(fieldErrors.brandColor)}
                  aria-describedby={fieldErrors.brandColor ? "brand-hex-error" : undefined}
                  className="field-input caption-4 font-mono w-28"
                  aria-label="Hex color code"
                />
              </div>
              <FieldError id="brand-hex-error" message={fieldErrors.brandColor} />
            </div>

            {/* Launcher icon selector */}
            <div className="grid gap-2">
              <span className="caption-4 text-[#A1A1AA]">Launcher icon</span>
              <div className="grid grid-cols-5 gap-2">
                {ICON_OPTIONS.map(({ id, label, Icon }) => {
                  const selected = settings.launcherIcon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateField("launcherIcon", id)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-3 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                        selected
                          ? "border-[#E8C547] bg-[#131209] text-[#E8C547]"
                          : "border-[#313131] bg-[#1F1F1F] text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
                      }`}
                    >
                      <Icon size={20} weight={selected ? "fill" : "regular"} aria-hidden="true" />
                      <span className="caption-5">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Surface theme + screen position */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <span className="caption-4 text-[#A1A1AA]">Widget surface theme</span>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#313131] bg-[#1F1F1F] p-1">
                  {THEME_OPTIONS.map((item) => {
                    const selected = settings.widgetTheme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateField("widgetTheme", item.id)}
                        className={`button-xsm rounded-lg py-2 transition-colors duration-300 ${
                          selected
                            ? "bg-[#E8C547] text-[#000000]"
                            : "text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2">
                <span className="caption-4 text-[#A1A1AA]">Corner placement</span>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#313131] bg-[#1F1F1F] p-1">
                  {(
                    [
                      { id: "bottom-right", label: "Bottom right" },
                      { id: "bottom-left", label: "Bottom left" },
                    ] as const
                  ).map((pos) => {
                    const selected = settings.position === pos.id;
                    return (
                      <button
                        key={pos.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateField("position", pos.id)}
                        className={`button-xsm rounded-lg py-2 transition-colors duration-300 ${
                          selected
                            ? "bg-[#E8C547] text-[#000000]"
                            : "text-[#A1A1AA] hover:bg-[#272727] hover:text-[#FFFFFF]"
                        }`}
                      >
                        {pos.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Behavior & Suggested Questions */}
          <div className="grid gap-4 border-t border-[#313131] pt-6">
            <p className="title-4 text-[#FFFFFF]">AI behavior and quick questions</p>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <label htmlFor="ai-language" className="caption-4 text-[#A1A1AA]">
                  Reply language
                </label>
                <select
                  id="ai-language"
                  value={settings.language}
                  onChange={(event) => updateField("language", event.target.value as WidgetSettings["language"])}
                  className="field-input body-6"
                >
                  <option value="auto" className="bg-[#181818]">Auto (Bangla, English, Banglish)</option>
                  <option value="bn" className="bg-[#181818]">Bangla</option>
                  <option value="en" className="bg-[#181818]">English</option>
                </select>
              </div>

              <div className="grid gap-2">
                <label htmlFor="ai-tone" className="caption-4 text-[#A1A1AA]">
                  Tone
                </label>
                <select
                  id="ai-tone"
                  value={settings.tone}
                  onChange={(event) => updateField("tone", event.target.value as WidgetSettings["tone"])}
                  className="field-input body-6"
                >
                  <option value="friendly" className="bg-[#181818]">Friendly</option>
                  <option value="professional" className="bg-[#181818]">Professional</option>
                  <option value="formal" className="bg-[#181818]">Formal</option>
                </select>
              </div>

              <div className="grid gap-2">
                <label htmlFor="ai-length" className="caption-4 text-[#A1A1AA]">
                  Answer length
                </label>
                <select
                  id="ai-length"
                  value={settings.length}
                  onChange={(event) => updateField("length", event.target.value as WidgetSettings["length"])}
                  className="field-input body-6"
                >
                  <option value="short" className="bg-[#181818]">Short</option>
                  <option value="balanced" className="bg-[#181818]">Balanced</option>
                  <option value="detailed" className="bg-[#181818]">Detailed</option>
                </select>
              </div>
            </div>

            {/* Suggested questions */}
            <div className="grid gap-2">
              <label htmlFor="new-suggested-q" className="caption-4 text-[#A1A1AA]">
                Quick questions (up to 4)
              </label>
              {settings.suggestedQuestions.length > 0 ? (
                <ul className="grid gap-2 list-none p-0 m-0">
                  {settings.suggestedQuestions.map((question, index) => (
                    <li
                      key={`${question}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#313131] bg-[#1F1F1F] px-3 py-2"
                    >
                      <span className="body-6 text-[#E4E4E7] truncate">{question}</span>
                      <button
                        type="button"
                        onClick={() => removeSuggestedQuestion(index)}
                        aria-label={`Remove ${question}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#272727] hover:text-[#F87171]"
                      >
                        <Trash size={14} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {settings.suggestedQuestions.length < 4 ? (
                <div className="grid gap-2">
                  <div className="flex gap-2">
                    <input
                      id="new-suggested-q"
                      type="text"
                      maxLength={80}
                      value={newQuestion}
                      onChange={(event) => {
                        setNewQuestion(event.target.value);
                        clearFieldError("newQuestion");
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addSuggestedQuestion();
                        }
                      }}
                      placeholder="Add a quick prompt visitors can click"
                      aria-invalid={Boolean(fieldErrors.newQuestion)}
                      aria-describedby={fieldErrors.newQuestion ? "new-suggested-q-error" : undefined}
                      className="field-input body-6 flex-1"
                    />
                    <button
                      type="button"
                      onClick={addSuggestedQuestion}
                      className="btn-secondary button-sm shrink-0"
                    >
                      <Plus size={14} weight="bold" aria-hidden="true" />
                      Add
                    </button>
                  </div>
                  <FieldError id="new-suggested-q-error" message={fieldErrors.newQuestion} />
                </div>
              ) : null}
            </div>

            <div className="grid gap-2">
              <label htmlFor="fallback-message" className="caption-4 text-[#A1A1AA]">
                Fallback message when evidence is missing
              </label>
              <input
                id="fallback-message"
                type="text"
                maxLength={300}
                value={settings.fallbackMessage}
                onChange={(event) => updateField("fallbackMessage", event.target.value)}
                aria-invalid={Boolean(fieldErrors.fallbackMessage)}
                aria-describedby={fieldErrors.fallbackMessage ? "fallback-message-error" : undefined}
                className="field-input body-6"
              />
              <FieldError id="fallback-message-error" message={fieldErrors.fallbackMessage} />
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.handoverEnabled}
                onChange={(event) => updateField("handoverEnabled", event.target.checked)}
                className="h-4 w-4 accent-[#E8C547]"
              />
              <span className="body-6 text-[#E4E4E7]">Allow visitors to request a human team reply</span>
            </label>
          </div>

          {error ? (
            <p role="alert" className="caption-4 text-[#F87171]">
              {error}
            </p>
          ) : null}
          {savedNotice ? (
            <p role="status" className="caption-4 text-[#34D399]">
              {savedNotice}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 border-t border-[#313131] pt-4">
            <button type="submit" disabled={saving} className="btn-primary button-sm">
              <FloppyDisk size={16} weight="bold" aria-hidden="true" />
              {saving ? "Saving changes" : "Save customization"}
            </button>
            {previewEnabled ? (
              <button type="button" onClick={previewLiveWidget} className="btn-secondary button-sm">
                <Play size={14} weight="fill" aria-hidden="true" />
                Test live widget
              </button>
            ) : null}
          </div>
        </form>

        {/* Right: Sticky real time visual preview of panel + floating launcher */}
        <aside
          aria-label="Live widget preview"
          className="xl:sticky xl:top-24 rounded-3xl border border-[#313131] bg-[#181818] p-6 grid gap-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Live preview</p>
              <p className="caption-5 mt-1 text-[#A1A1AA]">Updates as you type</p>
            </div>
            <span className="caption-5 font-mono rounded-lg border border-[#313131] bg-[#1F1F1F] px-2 py-1 text-[#A1A1AA]">
              {settings.widgetTheme} · {settings.position === "bottom-left" ? "left" : "right"}
            </span>
          </div>

          {/* Open chat panel mock */}
          <div
            className="rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: previewIsLight ? "#FFFFFF" : "#181818",
              borderColor: previewIsLight ? "#E4E4E7" : "#313131",
              color: previewIsLight ? "#18181B" : "#FFFFFF",
            }}
          >
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 border-b"
              style={{
                backgroundColor: previewIsLight ? "#FAFAFA" : "#1F1F1F",
                borderColor: previewIsLight ? "#E4E4E7" : "#313131",
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl title-4"
                  style={{ backgroundColor: brandColor, color: onBrand }}
                >
                  {initialLetter}
                  <span
                    className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#34D399]"
                    style={{ border: `2px solid ${previewIsLight ? "#FAFAFA" : "#1F1F1F"}` }}
                  />
                </div>
                <div className="min-w-0">
                  <p className="title-4 truncate">{settings.assistantName || "Support Assistant"}</p>
                  <p className="caption-5 truncate" style={{ color: previewIsLight ? "#52525B" : "#A1A1AA" }}>
                    AI assistant grounded in site policies
                  </p>
                </div>
              </div>
            </div>

            <div
              className="p-4 grid gap-3"
              style={{ backgroundColor: previewIsLight ? "#F4F4F5" : "#121212" }}
            >
              <div
                className="max-w-[90%] rounded-xl border px-3 py-2.5 body-6"
                style={{
                  backgroundColor: previewIsLight ? "#FFFFFF" : "#1F1F1F",
                  borderColor: previewIsLight ? "#E4E4E7" : "#313131",
                  color: previewIsLight ? "#18181B" : "#E4E4E7",
                }}
              >
                {settings.welcomeMessage || "Hi. Ask us anything about our store."}
              </div>

              {settings.suggestedQuestions.length > 0 ? (
                <div className="grid gap-1.5">
                  {settings.suggestedQuestions.slice(0, 3).map((q, i) => (
                    <div
                      key={`${q}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 caption-2"
                      style={{
                        backgroundColor: previewIsLight ? "#FFFFFF" : "#1F1F1F",
                        borderColor: previewIsLight ? "#E4E4E7" : "#313131",
                        color: previewIsLight ? "#18181B" : "#FFFFFF",
                      }}
                    >
                      <span className="truncate">{q}</span>
                      <ArrowUpRight size={13} style={{ color: previewIsLight ? "#71717A" : "#A1A1AA" }} aria-hidden="true" />
                    </div>
                  ))}
                </div>
              ) : null}

              <div
                className="justify-self-end max-w-[80%] rounded-xl px-3 py-2 body-6"
                style={{ backgroundColor: brandColor, color: onBrand }}
              >
                How long does delivery take?
              </div>
            </div>
          </div>

          {/* Launcher pill preview */}
          <div className={`flex ${settings.position === "bottom-left" ? "justify-start" : "justify-end"}`}>
            <div
              className="inline-flex items-center gap-3 rounded-full px-4 py-2"
              style={{
                backgroundColor: brandColor,
                color: onBrand,
                border: "1px solid rgba(255,255,255,0.2)",
              }}
            >
              <span
                className="relative flex h-9 w-9 items-center justify-center rounded-full"
                style={{ backgroundColor: "rgba(0,0,0,0.14)" }}
              >
                <ActiveIcon size={18} weight="fill" aria-hidden="true" />
                <span
                  className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#34D399]"
                  style={{ border: `2px solid ${brandColor}` }}
                />
              </span>
              <div className="text-left pr-1">
                <p className="button-sm leading-tight">{effectiveLauncherLabel}</p>
                {effectiveSubtext ? (
                  <p className="caption-5 opacity-85 leading-tight">{effectiveSubtext}</p>
                ) : null}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
