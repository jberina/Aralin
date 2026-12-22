import { extractText } from "unpdf";
import type { SourceType } from "@/lib/db/types";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_PAGES = 60;

export interface ExtractedSource {
  text: string;
  sourceType: Extract<SourceType, "pdf" | "txt" | "md" | "paste">;
  pageCount?: number;
  fileName?: string;
}

export class IngestionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "IngestionError";
    this.status = status;
  }
}

function detectFileKind(fileName: string, mimeType: string): "pdf" | "txt" | "md" | null {
  const lowerName = fileName.toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  if (lowerName.endsWith(".pdf") || lowerMime === "application/pdf") {
    return "pdf";
  }
  if (lowerName.endsWith(".md") || lowerName.endsWith(".markdown") || lowerMime === "text/markdown") {
    return "md";
  }
  if (lowerName.endsWith(".txt") || lowerMime === "text/plain") {
    return "txt";
  }
  return null;
}

/**
 * Extracts clean text from PDF (via unpdf), TXT, or MD files with strict size & page guards.
 */
export async function extractTextFromFile(file: File): Promise<ExtractedSource> {
  if (file.size === 0) {
    throw new IngestionError("The uploaded file is empty.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new IngestionError(
      `File exceeds the 5 MB upload limit (${(file.size / (1024 * 1024)).toFixed(1)} MB uploaded).`
    );
  }

  const kind = detectFileKind(file.name, file.type);
  if (!kind) {
    throw new IngestionError(
      "Unsupported file type. Please upload a PDF, TXT, or Markdown (.md) file."
    );
  }

  if (kind === "txt" || kind === "md") {
    const raw = await file.text();
    const cleaned = raw.replace(/\u0000/g, "").trim();
    if (!cleaned) {
      throw new IngestionError("No readable text was found in this file.");
    }
    return {
      text: cleaned,
      sourceType: kind,
      fileName: file.name,
    };
  }

  // PDF extraction using unpdf (clean Node/serverless compatibility without native canvas)
  try {
    const arrayBuffer = await file.arrayBuffer();
    const result = await extractText(new Uint8Array(arrayBuffer), {
      mergePages: true,
    });

    if (result.totalPages > MAX_PDF_PAGES) {
      throw new IngestionError(
        `This PDF has ${result.totalPages} pages, which exceeds the ${MAX_PDF_PAGES}-page limit for v1. Try uploading a shorter chapter or excerpt.`
      );
    }

    const extracted = result.text.trim();

    if (!extracted || extracted.length < 40) {
      throw new IngestionError(
        "No selectable text was found in this PDF. Scanned image-only PDFs require OCR, which is outside v1 — try pasting your notes or uploading a text-based PDF."
      );
    }

    return {
      text: extracted,
      sourceType: "pdf",
      pageCount: result.totalPages,
      fileName: file.name,
    };
  } catch (err) {
    if (err instanceof IngestionError) throw err;
    throw new IngestionError(
      "Unable to parse this PDF file. Please verify it is not encrypted or corrupted, or paste the notes directly."
    );
  }
}
