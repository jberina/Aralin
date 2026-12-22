import { describe, expect, it } from "vitest";
import { sanitizePdfText, slugifyFilename } from "./summary-pdf";

describe("summary-pdf helpers", () => {
  it("converts non-WinAnsi characters cleanly for built-in PDF fonts", () => {
    const raw = "Glucose → Pyruvate — “net yield” ≤ 2 ATP • ≈ 90%";
    expect(sanitizePdfText(raw)).toBe(
      'Glucose -> Pyruvate -- "net yield" <= 2 ATP - ~ 90%'
    );
  });

  it("creates clean aralin summary filenames", () => {
    expect(slugifyFilename("Ang Rebolusyong Pilipino ng 1896!")).toBe(
      "aralin-ang-rebolusyong-pilipino-ng-1896-summary.pdf"
    );
  });
});
