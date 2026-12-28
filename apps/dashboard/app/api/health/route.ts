import { NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { providerConfigFromEnv } from "@webassist/ai-core";

export const dynamic = "force-dynamic";

export async function GET() {
  const providers = providerConfigFromEnv();
  try {
    const store = createStore();
    // Lightweight read to confirm database connectivity without exposing tenant data
    await store.getOrganization("00000000-0000-0000-0000-000000000000");
    return NextResponse.json({
      ok: true,
      dataStore: store.kind,
      llmProvider: providers.llmProvider,
      embeddingProvider: providers.embeddingProvider,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        dataStore: process.env.DATA_STORE ?? "memory",
        error: error instanceof Error ? error.message : "Database check failed",
      },
      { status: 503 },
    );
  }
}
