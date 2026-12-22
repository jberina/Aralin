"use client";

import React, { useState } from "react";
import { RotateCw, Sparkles } from "lucide-react";
import { SpringCard } from "@/components/motion/spring-card";
import { CitationPulse } from "@/components/motion/citation-pulse";
import { CitationPill } from "@/components/workspace/citation-pill";
import { Badge } from "@/components/ui/badge";

const DEMO_CARDS = {
  en: {
    langLabel: "English",
    lessonTitle: "Cellular Respiration",
    front: "Why does NADH yield more ATP than FADH2 during oxidative phosphorylation?",
    back: "NADH enters the electron transport chain at Complex I (which pumps H+ protons), whereas FADH2 enters at Complex II and bypasses Complex I proton pumping.",
    sourceId: "s5",
    sourceHeading: "Electron Transport Chain & Proton Motive Force",
    sourceText:
      "NADH donates electrons to Complex I, whereas FADH2 donates electrons at a slightly lower energy level to Complex II. Complexes I, III, and IV pump H+ ions from the matrix into the intermembrane space, establishing the proton motive force.",
  },
  fil: {
    langLabel: "Filipino",
    lessonTitle: "Rebolusyong Pilipino ng 1896",
    front: "Ano ang simbolikong kahulugan ng pagpunit ng sedula sa Pugad Lawin?",
    back: "Ito ay tahasang pagtakwil sa kapangyarihang kolonyal ng Espanya at nagsilbing hudyat ng pagsisimula ng armadong himagsikan.",
    sourceId: "s4",
    sourceHeading: "Pagkatuklas ng Katipunan at Sigaw sa Pugad Lawin",
    sourceText:
      "Nagpulong sina Bonifacio at ang mga Katipunero noong huling bahagi ng Agosto 1896 sa Balintawak o Pugad Lawin. Dito nila sabay-sabay na pinunit ang kanilang mga sedula bilang tahasang pagtakwil sa kapangyarihang kolonyal.",
  },
} as const;

export function LandingHeroPreview() {
  const [lang, setLang] = useState<"en" | "fil">("en");
  const [flipped, setFlipped] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const [highlighted, setHighlighted] = useState(false);

  const card = DEMO_CARDS[lang];

  const handleLangChange = (next: "en" | "fil") => {
    setLang(next);
    setFlipped(false);
    setHighlighted(false);
  };

  const handleCiteClick = () => {
    setHighlighted(true);
    setPulseKey((k) => k + 1);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {(["en", "fil"] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => handleLangChange(code)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                lang === code
                  ? "bg-accent text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {code === "en" ? "English" : "Filipino"}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <RotateCw className="h-3.5 w-3.5 text-accent" />
          <span>Interactive card — tap to flip</span>
        </span>
      </div>

      <SpringCard
        isFlipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        className="h-[252px] sm:h-[268px]"
        ariaLabel="Flip interactive preview flashcard"
        front={
          <div className="flex h-full flex-col justify-between p-6 paper-rule">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="default">{card.lessonTitle}</Badge>
              <span className="font-mono text-[11px] text-ink-muted">
                FSRS · ACTIVE RECALL
              </span>
            </div>
            <p className="font-display text-xl sm:text-[23px] leading-[1.35] text-ink">
              {card.front}
            </p>
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Click or press Space to reveal</span>
              <span className="font-mono text-accent-ink">[{card.sourceId}]</span>
            </div>
          </div>
        }
        back={
          <div className="flex h-full flex-col justify-between bg-accent-soft/25 p-6">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="accent">Grounded Answer</Badge>
              <CitationPill
                sourceId={card.sourceId}
                active={highlighted}
                onSelect={handleCiteClick}
              />
            </div>
            <p className="text-[15px] leading-[1.65] text-ink">{card.back}</p>
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Click [{card.sourceId}] to highlight source below
              </span>
              <span className="font-mono text-ink-muted">1–4 FSRS</span>
            </div>
          </div>
        }
      />

      {/* Live linked source passage below the card */}
      <CitationPulse
        isHighlighted={highlighted}
        pulseKey={pulseKey}
        className={`p-4 ${highlighted ? "border-highlight" : "border-border"}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                highlighted
                  ? "bg-highlight text-white"
                  : "bg-surface-subtle text-accent-ink"
              }`}
            >
              {card.sourceId}
            </span>
            <span className="truncate text-xs font-semibold text-ink">
              {card.sourceHeading}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCiteClick}
            className="text-[11px] font-medium text-accent-ink hover:underline cursor-pointer shrink-0"
          >
            Pulse citation
          </button>
        </div>
        <p className="mt-2 text-xs leading-[1.65] text-ink-secondary">
          {card.sourceText}
        </p>
      </CitationPulse>
    </div>
  );
}
