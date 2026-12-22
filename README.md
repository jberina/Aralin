# Aralin

> **Understand fast. Retain longer.**  
> Local-first AI study workspace for **English (`en`)** and **Filipino (`fil`)** learners.

Aralin turns PDFs, Markdown files, and raw lecture notes into **citation-linked summaries**, **FSRS spaced-repetition flashcards**, **MCQ + rubric-graded short-answer quizzes**, and **printable A4 PDF study handouts** — stored purely locally in your browser (`IndexedDB`) with zero login wall and full offline support.

---

## Key Features

- **Citation-Linked Split-Pane Workspace:** Every summary bullet, definition, exam takeaway, flashcard back, and quiz explanation cites deterministic source chunks (`[s1]`, `[s2]`, ...). Clicking any `[s#]` pill smoothly scrolls the Source Pane to the exact passage with a warm amber highlight pulse.
- **Strict English (`en`) & Filipino (`fil`) Output:** Versioned AI prompts and Zod-validated structured outputs generate clean academic English or natural academic Filipino (no Taglish).
- **FSRS Spaced Repetition (`ts-fsrs`):** Modern scientific scheduling with 3D spring-flip cards, swipe gestures, keyboard-first review (`Space`, `1`–`4`), live interval previews, and mastery rings.
- **MCQ & Rubric-Graded Short-Answer Quizzes:** Instant multiple-choice feedback plus open-ended conceptual prompts graded point-by-point against checkable rubrics (`matchedPoints`, `missedPoints`, score, and actionable feedback).
- **Client-Side A4 PDF Summary Handout (`jsPDF`):** Dynamically loaded on click — exports an editorial A4 PDF report with overview box, cited sections, definitions table, exam takeaways, and running page numbers (`Aralin · Page X of Y`).
- **Purely Local-First (`Dexie` IndexedDB) + Portable JSON Backup:** Zero login, zero external database cost, works offline after first load, and supports one-click JSON export/import in Settings.
- **Zero-API-Cost Portfolio Demo:** Ships with two preloaded interactive sample lessons (*Cellular Respiration & Energy Harvest* in English and *Ang Rebolusyong Pilipino ng 1896* in Filipino) plus cookie + IP daily guest rate limiting.

---

## Architecture

```mermaid
flowchart LR
    Browser["Next.js App Router UI (Warm Paper / Charcoal + Motion)"]
    IDB["Dexie IndexedDB (Lessons, FSRS Cards, Attempts, Prefs)"]
    PDF["Client-side jsPDF (Lazy-loaded A4 Export)"]
    Ingest["POST /api/ingest (unpdf + deterministic chunker + quota token)"]
    Gen["POST /api/generate/{summary,flashcards,quiz} (Vercel AI SDK + Zod)"]
    Grade["POST /api/grade (AI rubric grader + local fallback)"]
    LLM["Gemini 2.5 Flash (@ai-sdk/google)"]

    Browser <--> IDB
    Browser --> PDF
    Browser --> Ingest
    Ingest -->|signed generationToken| Gen
    Gen --> LLM
    Browser --> Grade
    Grade --> LLM
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| **UI & Motion** | `motion` (`<MotionConfig reducedMotion="user">`), `lucide-react`, Radix UI (`Dialog`, `Tabs`) |
| **AI & Schemas** | Vercel AI SDK (`ai` + `@ai-sdk/google`), `zod` |
| **Spaced Repetition** | `ts-fsrs` |
| **Local Persistence** | `dexie`, `dexie-react-hooks` (IndexedDB) |
| **Document Parsing & PDF** | `unpdf` (serverless-safe PDF text extraction), `jspdf` (client-side A4 handout export) |
| **Testing** | `vitest` |

---

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   # AI Provider (Vercel AI SDK)
   GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_api_key

   # Rate Limiting & Signing
   RATE_LIMIT_SECRET=replace-with-a-random-32-char-secret
   GUEST_DAILY_LESSON_LIMIT=4
   ```

   > **Note:** Even without `GOOGLE_GENERATIVE_AI_API_KEY`, the preloaded English and Filipino sample lessons work end-to-end (citation highlights, FSRS review, local rubric short-answer grading, PDF export, and JSON backup).

3. **Run development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

---

## Scripts

```bash
npm run dev        # Start local Next.js dev server
npm run build      # Production Next.js build
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run lint       # ESLint check
npm test           # Run Vitest unit suite
```

---

## Production Rate-Limiting Note

In v1, [`src/lib/security/rate-limit.ts`](src/lib/security/rate-limit.ts) combines a signed `HttpOnly` cookie with an in-memory IP store behind the `RateLimitStore` interface so single-instance/demo hosting requires zero infrastructure. A single signed `generationToken` issued by `/api/ingest` covers `/api/generate/summary`, `/api/generate/flashcards`, and `/api/generate/quiz` so creating one full lesson consumes only **1** daily quota slot.

For multi-instance production deployments on Vercel, swap `MemoryRateLimitStore` with an **Upstash Redis** implementation behind the same `RateLimitStore` interface.

---

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com).
3. Add `GOOGLE_GENERATIVE_AI_API_KEY`, `RATE_LIMIT_SECRET`, and `GUEST_DAILY_LESSON_LIMIT` in Project Settings -> Environment Variables.
4. Deploy — `unpdf` runs cleanly on Vercel Node.js Serverless Functions with zero native canvas dependencies.
