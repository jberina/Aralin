import React from "react";
import type { OrbitBook } from "@/data/orbit-books";

/**
 * Crisp Swiss / International Typographic Style SVG + HTML hardcover designs
 * for all 12 study books. Zero external assets; instant offline paint.
 */
export function BookCoverArt({ book }: { book: OrbitBook }) {
  switch (book.id) {
    case "cellular":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg
            viewBox="0 0 200 266"
            className="h-full w-full"
            aria-hidden="true"
          >
            <line x1="16" y1="36" x2="184" y2="36" stroke="#1a1a1a" strokeWidth="1" />
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="600"
              letterSpacing="1.4"
              fill="#1a1a1a"
            >
              BIO 101 · EN
            </text>
            <text
              x="184"
              y="26"
              textAnchor="end"
              fontSize="8.5"
              fontWeight="600"
              fill="#6f6c64"
            >
              01
            </text>
            <text
              x="15"
              y="76"
              fontSize="31"
              fontWeight="700"
              letterSpacing="-1.4"
              fill="#141414"
            >
              CELLULAR
            </text>
            <text
              x="16"
              y="93"
              fontSize="9.5"
              fontWeight="500"
              fill="#55524b"
            >
              ATP Synthesis &amp; Pathways
            </text>
            {/* Concentric membrane geometry */}
            <circle cx="110" cy="182" r="56" fill="none" stroke="#1a1a1a" strokeWidth="1.6" />
            <circle cx="110" cy="182" r="42" fill="none" stroke="#1a1a1a" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx="110" cy="182" r="26" fill="#1a1a1a" />
            <circle cx="110" cy="182" r="10" fill="#ecebe6" />
            <circle cx="62" cy="144" r="5" fill="#b84a27" />
            <line x1="16" y1="248" x2="184" y2="248" stroke="#1a1a1a" strokeWidth="0.9" />
            <text x="16" y="259" fontSize="7.5" letterSpacing="1.2" fill="#55524b">
              ARALIN MONOGRAPH
            </text>
          </svg>
        </div>
      );

    case "1896":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <rect x="0" y="0" width="200" height="266" fill="#f26b1d" />
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.4"
              fill="#141414"
            >
              KASAYSAYAN · FIL
            </text>
            <line x1="16" y1="34" x2="184" y2="34" stroke="#141414" strokeWidth="1.2" />
            <text
              x="12"
              y="124"
              fontSize="74"
              fontWeight="700"
              letterSpacing="-4.5"
              fill="#141414"
            >
              1896
            </text>
            {/* Geometric 8-ray Philippine sun motif */}
            <g transform="translate(132 194)" stroke="#141414" strokeWidth="2.4">
              <circle cx="0" cy="0" r="15" fill="#141414" />
              <line x1="0" y1="-34" x2="0" y2="-21" />
              <line x1="0" y1="21" x2="0" y2="34" />
              <line x1="-34" y1="0" x2="-21" y2="0" />
              <line x1="21" y1="0" x2="34" y2="0" />
              <line x1="-24" y1="-24" x2="-15" y2="-15" />
              <line x1="15" y1="15" x2="24" y2="24" />
              <line x1="24" y1="-24" x2="15" y2="-15" />
              <line x1="-15" y1="15" x2="-24" y2="24" />
            </g>
            <text x="16" y="216" fontSize="11" fontWeight="700" fill="#141414">
              Rebolusyong
            </text>
            <text x="16" y="230" fontSize="11" fontWeight="700" fill="#141414">
              Pilipino
            </text>
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#141414">
              KATIPUNAN ARCHIVE · 02
            </text>
          </svg>
        </div>
      );

    case "rules-of-recall":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <rect x="0" y="0" width="24" height="266" fill="#1f4fd6" />
            <text
              x="36"
              y="28"
              fontSize="8.5"
              fontWeight="600"
              letterSpacing="1.3"
              fill="#1f4fd6"
            >
              ARALIN GUIDE
            </text>
            <text
              x="36"
              y="72"
              fontSize="29"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Rules of
            </text>
            <text
              x="36"
              y="102"
              fontSize="29"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Recall
            </text>
            {/* Swiss stepped index bars */}
            <rect x="36" y="130" width="144" height="18" rx="2" fill="#f26b1d" />
            <rect x="36" y="156" width="112" height="18" rx="2" fill="#1f4fd6" />
            <rect x="36" y="182" width="78" height="18" rx="2" fill="#141414" />
            <text x="42" y="142" fontSize="8" fontWeight="700" fill="#efe6d4">
              01 · RETRIEVE FIRST
            </text>
            <text x="42" y="168" fontSize="8" fontWeight="700" fill="#efe6d4">
              02 · CITE PASSAGE
            </text>
            <text x="42" y="194" fontSize="8" fontWeight="700" fill="#efe6d4">
              03 · SPACE IT
            </text>
            <text x="36" y="250" fontSize="7.5" letterSpacing="1.1" fill="#5e594f">
              ACTIVE STUDY METHODS · 03
            </text>
          </svg>
        </div>
      );

    case "memory-curves":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <text
              x="16"
              y="26"
              fontSize="8"
              fontWeight="600"
              letterSpacing="1.4"
              fill="#efe6d4"
              opacity="0.75"
            >
              FLASHCARDS HANDBOOK
            </text>
            <line x1="16" y1="35" x2="184" y2="35" stroke="#efe6d4" strokeOpacity="0.3" />
            <text
              x="16"
              y="72"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.1"
              fill="#efe6d4"
            >
              Memory
            </text>
            <text
              x="16"
              y="102"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.1"
              fill="#efe6d4"
            >
              Curves
            </text>
            {/* Spaced repetition retention arcs */}
            <path
              d="M 16 146 Q 42 214 68 224 M 68 146 Q 100 186 126 196 M 126 146 Q 158 164 184 170"
              fill="none"
              stroke="#efe6d4"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line x1="68" y1="138" x2="68" y2="226" stroke="#efe6d4" strokeOpacity="0.35" strokeDasharray="3 3" />
            <line x1="126" y1="138" x2="126" y2="226" stroke="#efe6d4" strokeOpacity="0.35" strokeDasharray="3 3" />
            <circle cx="68" cy="146" r="4" fill="#efe6d4" />
            <circle cx="126" cy="146" r="4" fill="#efe6d4" />
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#efe6d4" opacity="0.72">
              STABILITY · INTERVAL · 04
            </text>
          </svg>
        </div>
      );

    case "read-it-clear":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <rect x="16" y="48" width="168" height="32" fill="#f7d23e" />
            <rect x="16" y="88" width="124" height="32" fill="#f7d23e" />
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="600"
              letterSpacing="1.3"
              fill="#141414"
            >
              ACADEMIC WRITING
            </text>
            <text
              x="22"
              y="74"
              fontSize="27"
              fontWeight="700"
              letterSpacing="-1.1"
              fill="#141414"
            >
              Read It
            </text>
            <text
              x="22"
              y="114"
              fontSize="27"
              fontWeight="700"
              letterSpacing="-1.1"
              fill="#141414"
            >
              Clear
            </text>
            {/* Clean structured prose lines */}
            <g fill="#141414" opacity="0.82">
              <rect x="16" y="152" width="168" height="5" />
              <rect x="16" y="166" width="142" height="5" />
              <rect x="16" y="180" width="160" height="5" />
              <rect x="16" y="194" width="108" height="5" />
              <rect x="16" y="214" width="54" height="12" rx="6" fill="#141414" />
            </g>
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#2c2440">
              HUMANITIES SEMINAR · 05
            </text>
          </svg>
        </div>
      );

    case "wave-states":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="600"
              letterSpacing="1.4"
              fill="#f4f1ea"
              opacity="0.82"
            >
              PHYSICS 102
            </text>
            <text
              x="16"
              y="68"
              fontSize="30"
              fontWeight="700"
              letterSpacing="-1.3"
              fill="#f4f1ea"
            >
              Wave
            </text>
            <text
              x="16"
              y="98"
              fontSize="30"
              fontWeight="700"
              letterSpacing="-1.3"
              fill="#f4f1ea"
            >
              States
            </text>
            {/* Standing harmonic interference curves */}
            {[0, 1, 2, 3, 4].map((row) => (
              <path
                key={row}
                d={`M 16 ${146 + row * 18} C 60 ${122 + row * 18}, 86 ${172 + row * 18}, 122 ${146 + row * 18} S 164 ${124 + row * 18}, 184 ${146 + row * 18}`}
                fill="none"
                stroke="#f4f1ea"
                strokeWidth={row === 2 ? "2.4" : "1.1"}
                strokeOpacity={row === 2 ? 1 : 0.55}
              />
            ))}
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#f4f1ea" opacity="0.78">
              HARMONICS &amp; OPTICS · 06
            </text>
          </svg>
        </div>
      );

    case "routes-and-shifts":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.4"
              fill="#141414"
            >
              WORLD HISTORY
            </text>
            <text
              x="16"
              y="68"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Routes &amp;
            </text>
            <text
              x="16"
              y="98"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Shifts
            </text>
            {/* Cartographic maritime arcs */}
            <circle cx="100" cy="182" r="54" fill="none" stroke="#141414" strokeWidth="1.4" />
            <ellipse cx="100" cy="182" rx="28" ry="54" fill="none" stroke="#141414" strokeWidth="1.2" />
            <line x1="46" y1="182" x2="154" y2="182" stroke="#141414" strokeWidth="1.2" />
            <path d="M 48 164 Q 102 198 152 162" fill="none" stroke="#141414" strokeWidth="2.6" />
            <circle cx="52" cy="164" r="4.5" fill="#141414" />
            <circle cx="148" cy="164" r="4.5" fill="#141414" />
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#141414">
              TRADE &amp; EMPIRES · 07
            </text>
          </svg>
        </div>
      );

    case "quiet-notes":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <line x1="46" y1="0" x2="46" y2="266" stroke="#141414" strokeWidth="1.2" />
            {[56, 86, 116, 146, 176, 206, 236].map((y) => (
              <line
                key={y}
                x1="16"
                y1={y}
                x2="184"
                y2={y}
                stroke="#141414"
                strokeOpacity="0.22"
                strokeWidth="0.9"
              />
            ))}
            <text
              x="56"
              y="32"
              fontSize="8.5"
              fontWeight="600"
              letterSpacing="1.3"
              fill="#141414"
            >
              STUDY SYSTEMS
            </text>
            <text
              x="56"
              y="104"
              fontSize="29"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Quiet
            </text>
            <text
              x="56"
              y="134"
              fontSize="29"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Notes
            </text>
            <rect x="22" y="168" width="16" height="38" rx="8" fill="#141414" />
            <text x="56" y="252" fontSize="7.5" letterSpacing="1.2" fill="#2c2b29">
              CALM WORKFLOW · 08
            </text>
          </svg>
        </div>
      );

    case "voice-and-press":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <rect x="16" y="16" width="168" height="22" fill="#141414" />
            <text
              x="24"
              y="30"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.5"
              fill="#ffe066"
            >
              PHILIPPINE PRESS
            </text>
            <text
              x="16"
              y="84"
              fontSize="30"
              fontWeight="700"
              letterSpacing="-1.3"
              fill="#ffe066"
            >
              Voice &amp;
            </text>
            <text
              x="16"
              y="114"
              fontSize="30"
              fontWeight="700"
              letterSpacing="-1.3"
              fill="#ffe066"
            >
              Press
            </text>
            {/* Editorial broadsheet column blocks */}
            <rect x="16" y="138" width="78" height="94" fill="#ffe066" />
            <rect x="102" y="138" width="82" height="42" fill="#141414" />
            <rect x="102" y="188" width="82" height="44" fill="none" stroke="#ffe066" strokeWidth="2" />
            <circle cx="55" cy="185" r="20" fill="#ec3d8c" />
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#141414">
              CIVIC ARCHIVE · 09
            </text>
          </svg>
        </div>
      );

    case "moral-logic":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="600"
              letterSpacing="1.4"
              fill="#d7ff3a"
            >
              PHILOSOPHY 101
            </text>
            <text
              x="16"
              y="68"
              fontSize="30"
              fontWeight="700"
              letterSpacing="-1.3"
              fill="#f4f1ea"
            >
              Moral
            </text>
            <text
              x="16"
              y="98"
              fontSize="30"
              fontWeight="700"
              letterSpacing="-1.3"
              fill="#d7ff3a"
            >
              Logic
            </text>
            {/* Intersecting syllogism rings */}
            <circle cx="82" cy="178" r="42" fill="none" stroke="#d7ff3a" strokeWidth="2" />
            <circle cx="122" cy="178" r="42" fill="none" stroke="#f4f1ea" strokeWidth="1.5" />
            <circle cx="102" cy="178" r="7" fill="#d7ff3a" />
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#999990">
              ETHICS &amp; REASON · 10
            </text>
          </svg>
        </div>
      );

    case "carbon-bonds":
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.4"
              fill="#d62b20"
            >
              CHEMISTRY 201
            </text>
            <text
              x="16"
              y="68"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Carbon
            </text>
            <text
              x="16"
              y="98"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#d62b20"
            >
              Bonds
            </text>
            {/* Benzene / organic hexagonal lattice */}
            <g stroke="#d62b20" strokeWidth="2.4" fill="none">
              <polygon points="100,136 132,154 132,190 100,208 68,190 68,154" />
              <circle cx="100" cy="172" r="18" strokeDasharray="4 3" strokeWidth="1.6" />
              <line x1="100" y1="118" x2="100" y2="136" />
              <line x1="132" y1="190" x2="152" y2="202" />
              <line x1="68" y1="190" x2="48" y2="202" />
            </g>
            <circle cx="100" cy="118" r="5" fill="#141414" />
            <circle cx="152" cy="202" r="5" fill="#d62b20" />
            <circle cx="48" cy="202" r="5" fill="#141414" />
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#5b574f">
              ORGANIC MECHANISMS · 11
            </text>
          </svg>
        </div>
      );

    default:
      return (
        <div
          className="folio-art"
          style={{ background: book.cover, color: book.ink }}
        >
          <svg viewBox="0 0 200 266" className="h-full w-full" aria-hidden="true">
            <text
              x="16"
              y="26"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.4"
              fill="#141414"
            >
              LITERATURE LAB
            </text>
            <text
              x="16"
              y="68"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Signal &amp;
            </text>
            <text
              x="16"
              y="98"
              fontSize="28"
              fontWeight="700"
              letterSpacing="-1.2"
              fill="#141414"
            >
              Prose
            </text>
            {/* Cadence meter bars */}
            {[28, 56, 84, 46, 98, 66, 38, 76, 52].map((h, idx) => (
              <rect
                key={idx}
                x={18 + idx * 19}
                y={224 - h}
                width="11"
                height={h}
                fill="#141414"
              />
            ))}
            <text x="16" y="252" fontSize="7.5" letterSpacing="1.2" fill="#141414">
              CLOSE READING · 12
            </text>
          </svg>
        </div>
      );
  }
}
