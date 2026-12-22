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

/**
 * Generates and downloads an editorial A4 PDF summary report 100% client-side.
 * Dynamically imports jsPDF on click to keep the initial bundle lean.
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

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  // Editorial palette (RGB)
  const TERRACOTTA: [number, number, number] = [184, 74, 39];
  const INK: [number, number, number] = [28, 27, 24];
  const MUTED: [number, number, number] = [92, 88, 79];
  const PAPER_TINT: [number, number, number] = [247, 243, 235];
  const TAKEAWAY_TINT: [number, number, number] = [251, 240, 217];
  const BORDER_WARM: [number, number, number] = [225, 219, 206];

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
  doc.text("ARALIN STUDY SUMMARY", marginX, y);

  const langLabel = lesson.language === "fil" ? "FILIPINO (FIL)" : "ENGLISH (EN)";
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
  const titleLines = doc.splitTextToSize(sanitizePdfText(lesson.title), contentWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 8.5 + 3;

  // Hairline rule
  doc.setDrawColor(...BORDER_WARM);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // Tinted Overview (TL;DR) box
  const tldrTitle = lesson.language === "fil" ? "Buod (Overview)" : "Overview (TL;DR)";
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
    lesson.language === "fil" ? "Mga Pangunahing Paksa" : "Key Concepts & Breakdown";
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
        bullet.sourceIds.length > 0
          ? ` [${bullet.sourceIds.join(", ")}]`
          : "";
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

  // Key Terms / Definitions table
  if (lesson.summary.definitions.length > 0) {
    ensureSpace(22);
    const defHeader =
      lesson.language === "fil"
        ? "Mga Susing Termino at Kahulugan"
        : "Key Terms & Definitions";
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

  // Exam Takeaways callout
  if (lesson.summary.examTakeaways.length > 0) {
    const takeawayHeading =
      lesson.language === "fil"
        ? "Mahahalagang Paalala sa Pagsusulit"
        : "High-Yield Exam Takeaways";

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
      y += boxHeight + 6;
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

  // Running footer across every page: "Aralin · Page X of Y"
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
      sanitizePdfText(`Aralin - Understand fast. Retain longer.`),
      marginX,
      pageHeight - 9.5
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, pageHeight - 9.5, {
      align: "right",
    });
  }

  doc.save(slugifyFilename(lesson.title));
}
