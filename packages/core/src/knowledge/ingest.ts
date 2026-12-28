import { chunkMarkdown, createEmbedder, htmlToMarkdown, normalizeText, contentHash, providerConfigFromEnv } from "@webassist/ai-core";
import type { DataStore } from "@webassist/database";
import type { EmbeddingProvider } from "@webassist/ai-core";
import type { ChunkInput } from "@webassist/types";
import { safeFetch } from "./url-guard";

export interface IngestResult {
  documentId: string;
  version: number;
  chunkCount: number;
  status: "indexed";
}

export async function ingestDocument(
  store: DataStore,
  organizationId: string,
  documentId: string,
  embedder: EmbeddingProvider = createEmbedder(providerConfigFromEnv()),
): Promise<IngestResult> {
  const document = await store.getDocument(organizationId, documentId);
  if (!document) throw new Error("Document not found");

  await store.setDocumentStatus(organizationId, documentId, "processing");

  try {
    let title = document.title;
    let markdown: string;

    if (document.sourceType === "url") {
      if (!document.sourceUri) throw new Error("URL source is missing");
      const fetched = await safeFetch(document.sourceUri);
      if (fetched.status < 200 || fetched.status >= 300) throw new Error(`That page returned HTTP ${fetched.status}`);
      if (!fetched.contentType.includes("text/html") && !fetched.contentType.includes("text/plain")) {
        throw new Error("That page did not return readable HTML or text");
      }
      const decoded = new TextDecoder("utf-8").decode(fetched.body);
      const parsed = htmlToMarkdown(decoded);
      title = parsed.title ?? title;
      markdown = parsed.markdown;
    } else if (document.sourceType === "faq" || document.sourceType === "txt") {
      markdown = normalizeText(document.rawText ?? "");
    } else if ((document.sourceType === "pdf" || document.sourceType === "docx") && document.rawText?.trim()) {
      markdown = normalizeText(document.rawText);
    } else {
      throw new Error("PDF and DOCX parsing is not available yet. Use a text FAQ or website URL.");
    }

    if (!markdown.trim()) throw new Error("No readable content was found");
    const hash = contentHash(markdown);
    if (document.contentHash === hash && document.status === "indexed") {
      await store.updateDocument(organizationId, documentId, {
        status: "indexed",
        error: null,
        lastSyncedAt: new Date().toISOString(),
      });
      return { documentId, version: document.version, chunkCount: document.chunkCount, status: "indexed" };
    }

    const rawPieces = chunkMarkdown(markdown, { maxTokens: 600, overlapTokens: 75, title: title ?? undefined });
    const pieces = document.sourceType === "url" ? mergeSmallChunks(rawPieces, 550) : rawPieces;
    if (!pieces.length) throw new Error("No text could be chunked");

    const embeddings = await embedder.embed(pieces.map(piece => piece.content));
    if (embeddings.length !== pieces.length) throw new Error("Embedding provider returned an unexpected number of vectors");
    if (embeddings.some(vector => vector.length !== embedder.dimensions)) {
      throw new Error(`Embedding dimension mismatch: expected ${embedder.dimensions}`);
    }

    const chunks: ChunkInput[] = pieces.map((piece, index) => ({
      content: piece.content,
      headingPath: piece.headingPath,
      tokenCount: piece.tokenCount,
      embedding: embeddings[index]!,
      embeddingModel: embedder.model,
    }));

    const version = document.version + 1;
    await store.replaceChunks(organizationId, document.websiteId, documentId, version, chunks);
    await store.updateDocument(organizationId, documentId, {
      title,
      status: "indexed",
      error: null,
      contentHash: hash,
      version,
      chunkCount: chunks.length,
      lastSyncedAt: new Date().toISOString(),
    });

    return { documentId, version, chunkCount: chunks.length, status: "indexed" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Knowledge indexing failed";
    await store.setDocumentStatus(organizationId, documentId, "failed", message);
    throw error;
  }
}

/**
 * Webpages often have many short headings (e.g. card titles, category labels). Merging tiny adjacent chunks
 * from the same crawled page keeps full project/product context together instead of 15 tiny 1-line fragments.
 */
function mergeSmallChunks(
  pieces: { content: string; headingPath: string; tokenCount: number }[],
  maxTokens: number,
) {
  if (pieces.length <= 1) return pieces;
  const merged: { content: string; headingPath: string; tokenCount: number }[] = [];
  for (const piece of pieces) {
    const prev = merged.at(-1);
    if (prev && prev.tokenCount + piece.tokenCount <= maxTokens) {
      prev.content = `${prev.content}\n\n${piece.content}`;
      prev.tokenCount += piece.tokenCount;
      if (!prev.headingPath && piece.headingPath) prev.headingPath = piece.headingPath;
    } else {
      merged.push({ ...piece });
    }
  }
  return merged;
}
