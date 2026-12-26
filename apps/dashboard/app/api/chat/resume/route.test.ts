import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { OPTIONS } from "./route";

describe("OPTIONS /api/chat/resume", () => {
  it("allows preflight only from the registered website origin", async () => {
    const request = new NextRequest("http://localhost/api/chat/resume?key=wa_demo_dhakathreads", {
      method: "OPTIONS",
      headers: { origin: "https://dhakathreads.example" },
    });
    const response = await OPTIONS(request);

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("https://dhakathreads.example");
  });

  it("rejects an unrelated website origin", async () => {
    const request = new NextRequest("http://localhost/api/chat/resume?key=wa_demo_dhakathreads", {
      method: "OPTIONS",
      headers: { origin: "https://attacker.example" },
    });
    const response = await OPTIONS(request);

    expect(response.status).toBe(403);
  });
});
