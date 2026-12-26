import { describe, expect, it } from "vitest";
import { DEMO_SETTINGS } from "@webassist/database";
import type { Website } from "@webassist/types";
import { isWidgetOriginAllowed, widgetCorsHeaders } from "./widget-cors";

const website: Website = {
  id: "00000000-0000-4000-8000-0000000000a2",
  organizationId: "00000000-0000-4000-8000-0000000000a1",
  domain: "shop.example.com",
  allowedOrigins: ["https://shop.example.com"],
  publicKey: "wa_test_shop",
  settings: DEMO_SETTINGS,
  verifiedAt: null,
  createdAt: new Date(0).toISOString(),
};

describe("widget CORS", () => {
  it("allows registered origins and rejects unrelated origins", () => {
    expect(isWidgetOriginAllowed(website, "https://shop.example.com")).toBe(true);
    expect(isWidgetOriginAllowed(website, "https://attacker.example")).toBe(false);
  });

  it("reflects only the validated origin in CORS headers", () => {
    expect(widgetCorsHeaders("https://shop.example.com")).toMatchObject({
      "access-control-allow-origin": "https://shop.example.com",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      vary: "Origin",
    });
  });
});
