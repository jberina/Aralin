import type { jsPDF as JsPdfType } from "jspdf";
import type { Lesson } from "@/lib/db/types";

/**
 * Converts non-WinAnsi Unicode glyphs into clean ASCII / WinAnsi equivalents
 * so jsPDF's built-in Helvetica / Times fonts never emit garbled characters.
 */
export function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s*\u2014\s*/g, " -- ")
    .replace(/\u2013/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u2194/g, "<->")
    .replace(/\u2022/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/[\u2264]/g, "<=")
    .replace(/[\u2265]/g, ">=")
    .replace(/[\u2248]/g, "~")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

export function slugifyFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `aralin-${slug || "lesson"}-summary.pdf`;
}

// Shared editorial palette (RGB)
const TERRACOTTA: [number, number, number] = [184, 74, 39];
const INK: [number, number, number] = [28, 25, 23];
const MUTED: [number, number, number] = [92, 88, 79];
const PAPER_TINT: [number, number, number] = [247, 243, 235];
const TAKEAWAY_TINT: [number, number, number] = [251, 240, 217];
const BORDER_WARM: [number, number, number] = [225, 219, 206];

function renderLessonSummarySection(
  doc: JsPdfType,
  lesson: Lesson,
  options?: { topicIndex?: number; totalTopics?: number }
): void {
  if (!lesson.summary) return;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 20;
    }
  };

  // Top terracotta accent bar
  doc.setFillColor(...TERRACOTTA);
  doc.rect(0, 0, pageWidth, 4, "F");

  // Brand + metadata line
  y = 14;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...TERRACOTTA);
  const topLeftLabel =
    options?.topicIndex !== undefined && options?.totalTopics !== undefined
      ? `TOPIC ${options.topicIndex} OF ${options.totalTopics}  |  ARALIN STUDY SUMMARY`
      : "ARALIN STUDY SUMMARY";
  doc.text(topLeftLabel, marginX, y);

  const langLabel =
    lesson.language === "fil" ? "FILIPINO (FIL)" : "ENGLISH (EN)";
  const dateLabel = new Date(lesson.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const metaRight = sanitizePdfText(
    `${langLabel}  |  ${lesson.rawChunks.length} source sections  |  ${dateLabel}`
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(metaRight, pageWidth - marginX, y, { align: "right" });

  // Lesson title
  y += 9;
  doc.setFont("times", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...INK);
  const titleLines = doc.splitTextToSize(
    sanitizePdfText(lesson.title),
    contentWidth
  );
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 8.5 + 3;

  // Hairline rule
  doc.setDrawColor(...BORDER_WARM);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // Tinted Overview (TL;DR) box
  const tldrTitle =
    lesson.language === "fil" ? "Buod (Overview)" : "Overview (TL;DR)";
  const tldrText = sanitizePdfText(lesson.summary.tldr);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const tldrLines = doc.splitTextToSize(tldrText, contentWidth - 10);
  const tldrBoxHeight = 11 + tldrLines.length * 5.2;

  ensureSpace(tldrBoxHeight + 6);
  doc.setFillColor(...PAPER_TINT);
  doc.setDrawColor(...BORDER_WARM);
  doc.roundedRect(marginX, y, contentWidth, tldrBoxHeight, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...TERRACOTTA);
  doc.text(tldrTitle.toUpperCase(), marginX + 5, y + 6.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.text(tldrLines, marginX + 5, y + 12.5);
  y += tldrBoxHeight + 9;

  // Key Sections
  const sectionsHeader =
    lesson.language === "fil"
      ? "Mga Pangunahing Paksa"
      : "Main Concepts & Breakdown";
  ensureSpace(14);
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  doc.text(sectionsHeader, marginX, y);
  y += 6.5;

  for (const section of lesson.summary.sections) {
    ensureSpace(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...TERRACOTTA);
    const secTitleLines = doc.splitTextToSize(
      sanitizePdfText(section.title),
      contentWidth
    );
    doc.text(secTitleLines, marginX, y);
    y += secTitleLines.length * 5.2 + 2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.8);
    doc.setTextColor(...INK);

    for (const bullet of section.bullets) {
      const citationTag =
        bullet.sourceIds.length > 0 ? ` [${bullet.sourceIds.join(", ")}]` : "";
      const fullLine = sanitizePdfText(`${bullet.text}${citationTag}`);
      const wrapped = doc.splitTextToSize(fullLine, contentWidth - 6);
      ensureSpace(wrapped.length * 4.8 + 2.5);

      doc.setFillColor(...TERRACOTTA);
      doc.circle(marginX + 1.5, y - 1.3, 0.75, "F");
      doc.text(wrapped, marginX + 5.5, y);
      y += wrapped.length * 4.8 + 2.2;
    }

    y += 3.5;
  }

  // Terms & Definitions table
  if (lesson.summary.definitions.length > 0) {
    ensureSpace(22);
    const defHeader =
      lesson.language === "fil"
        ? "Mga Susing Termino at Kahulugan"
        : "Terms & Definitions";
    doc.setFont("times", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...INK);
    doc.text(defHeader, marginX, y);
    y += 6;

    const termColW = 50;
    const defColW = contentWidth - termColW - 6;

    for (const item of lesson.summary.definitions) {
      const termClean = sanitizePdfText(item.term);
      const cit =
        item.sourceIds.length > 0 ? ` [${item.sourceIds.join(", ")}]` : "";
      const defClean = sanitizePdfText(`${item.definition}${cit}`);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      const termLines = doc.splitTextToSize(termClean, termColW - 4);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      const defLines = doc.splitTextToSize(defClean, defColW - 4);

      const rowHeight = Math.max(termLines.length, defLines.length) * 4.7 + 5.5;
      ensureSpace(rowHeight + 2);

      doc.setDrawColor(...BORDER_WARM);
      doc.setFillColor(255, 255, 255);
      doc.rect(marginX, y, contentWidth, rowHeight, "FD");

      doc.setFont("helvetica", "bold");
      doc.setTextColor(...INK);
      doc.text(termLines, marginX + 3, y + 5.2);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MUTED);
      doc.text(defLines, marginX + termColW + 3, y + 5.2);

      y += rowHeight;
    }

    y += 8;
  }

  // Exam Notes callout
  if (lesson.summary.examTakeaways.length > 0) {
    const takeawayHeading =
      lesson.language === "fil"
        ? "Mahahalagang Paalala sa Pagsusulit"
        : "Exam Notes";

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.8);
    const preparedItems = lesson.summary.examTakeaways.map((t, idx) => {
      const cit = t.sourceIds.length > 0 ? ` [${t.sourceIds.join(", ")}]` : "";
      const text = sanitizePdfText(`${idx + 1}. ${t.point}${cit}`);
      return doc.splitTextToSize(text, contentWidth - 10);
    });

    const totalLines = preparedItems.reduce((sum, lines) => sum + lines.length, 0);
    const boxHeight = 13 + totalLines * 4.8 + preparedItems.length * 2;

    ensureSpace(Math.min(boxHeight + 6, 60));

    if (y + boxHeight <= bottomLimit) {
      doc.setFillColor(...TAKEAWAY_TINT);
      doc.setDrawColor(227, 198, 145);
      doc.roundedRect(marginX, y, contentWidth, boxHeight, 2, 2, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...TERRACOTTA);
      doc.text(takeawayHeading.toUpperCase(), marginX + 5, y + 6.8);

      let innerY = y + 13;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.6);
      doc.setTextColor(...INK);
      for (const lines of preparedItems) {
        doc.text(lines, marginX + 5, innerY);
        innerY += lines.length * 4.8 + 2;
      }
    } else {
      doc.setFont("times", "bold");
      doc.setFontSize(14);
      doc.setTextColor(...INK);
      doc.text(takeawayHeading, marginX, y);
      y += 6.5;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.8);
      for (const lines of preparedItems) {
        ensureSpace(lines.length * 4.8 + 3);
        doc.text(lines, marginX + 2, y);
        y += lines.length * 4.8 + 2.5;
      }
    }
  }
}

function addRunningFooters(doc: JsPdfType): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const pageCount = doc.getNumberOfPages();

  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_WARM);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(
      sanitizePdfText("Aralin - Understand fast. Retain longer."),
      marginX,
      pageHeight - 9.5
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, pageHeight - 9.5, {
      align: "right",
    });
  }
}

/**
 * Generates and downloads a single lesson's editorial A4 PDF summary report.
 */
export async function downloadSummaryPdf(lesson: Lesson): Promise<void> {
  if (!lesson.summary) {
    throw new Error("This lesson does not have a summary to export yet.");
  }

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  renderLessonSummarySection(doc, lesson);
  addRunningFooters(doc);
  doc.save(slugifyFilename(lesson.title));
}

/**
 * Compiles ALL saved lesson summaries into one multi-topic A4 Study Book PDF
 * complete with editorial cover header, Table of Contents with page numbers,
 * and every topic's full summary, sections, definitions, and exam notes.
 */
export async function downloadAllSummariesPdf(
  lessons: Lesson[]
): Promise<{ topicCount: number; pageCount: number }> {
  const validLessons = lessons.filter((l) => l.summary !== null);
  if (validLessons.length === 0) {
    throw new Error(
      "Create at least one lesson with a summary before exporting the study PDF."
    );
  }

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;

  // Reserve page 1 for Cover + Table of Contents (or multiple TOC pages if > 16 lessons)
  const tocPageCount = Math.max(1, Math.ceil(validLessons.length / 18));
  for (let p = 1; p < tocPageCount; p++) {
    doc.addPage();
  }

  // Render every topic starting on a fresh page and record its exact starting page number
  const tocEntries: Array<{
    title: string;
    language: string;
    sectionsCount: number;
    pageNumber: number;
  }> = [];

  validLessons.forEach((lesson, idx) => {
    doc.addPage();
    const startPage = doc.getNumberOfPages();
    tocEntries.push({
      title: lesson.title,
      language: lesson.language === "fil" ? "FIL" : "EN",
      sectionsCount: lesson.summary?.sections.length ?? 0,
      pageNumber: startPage,
    });
    renderLessonSummarySection(doc, lesson, {
      topicIndex: idx + 1,
      totalTopics: validLessons.length,
    });
  });

  // Back-fill Cover + Table of Contents on pages 1..tocPageCount
  doc.setPage(1);
  doc.setFillColor(...TERRACOTTA);
  doc.rect(0, 0, pageWidth, 5, "F");

  let y = 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...TERRACOTTA);
  doc.text("ARALIN STUDY COMPENDIUM", marginX, y);

  y += 12;
  doc.setFont("times", "bold");
  doc.setFontSize(28);
  doc.setTextColor(...INK);
  doc.text("All Topic Summaries", marginX, y);

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...MUTED);
  const dateText = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  doc.text(
    sanitizePdfText(
      `${validLessons.length} topic${validLessons.length === 1 ? "" : "s"} compiled  |  Exported ${dateText}`
    ),
    marginX,
    y
  );

  y += 8;
  doc.setDrawColor(...BORDER_WARM);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, pageWidth - marginX, y);

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...TERRACOTTA);
  doc.text("TABLE OF CONTENTS", marginX, y);
  y += 8;

  let currentTocPage = 1;
  tocEntries.forEach((entry, idx) => {
    if (y > 266 && currentTocPage < tocPageCount) {
      currentTocPage += 1;
      doc.setPage(currentTocPage);
      y = 24;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    const numPrefix = `${String(idx + 1).padStart(2, "0")}. `;
    const titleSafe = sanitizePdfText(`${numPrefix}${entry.title}`);
    const truncatedTitle =
      titleSafe.length > 62 ? `${titleSafe.slice(0, 59)}...` : titleSafe;
    doc.text(truncatedTitle, marginX, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    const rightMeta = `${entry.language}  |  p. ${entry.pageNumber}`;
    doc.text(rightMeta, pageWidth - marginX, y, { align: "right" });

    doc.setDrawColor(236, 232, 222);
    doc.setLineWidth(0.2);
    doc.line(marginX, y + 3, marginX + contentWidth, y + 3);
    y += 10.5;
  });

  addRunningFooters(doc);

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`aralin-all-summaries-${stamp}.pdf`);

  return {
    topicCount: validLessons.length,
    pageCount: doc.getNumberOfPages(),
  };
}
