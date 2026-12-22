import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { ToastProvider } from "@/components/ui/toast";

const newsreader = localFont({
  src: [
    {
      path: "../../public/fonts/newsreader-latin.woff2",
      style: "normal",
      weight: "200 800",
    },
    {
      path: "../../public/fonts/newsreader-italic-latin.woff2",
      style: "italic",
      weight: "200 800",
    },
  ],
  variable: "--font-newsreader",
  display: "swap",
});

const jakarta = localFont({
  src: "../../public/fonts/plus-jakarta-sans-latin.woff2",
  weight: "300 800",
  style: "normal",
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = localFont({
  src: "../../public/fonts/jetbrains-mono-latin.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Aralin — Understand fast. Retain longer.",
    template: "%s · Aralin",
  },
  description:
    "Local-first AI study workspace turning PDFs and lecture notes into citation-linked summaries, FSRS spaced-repetition flashcards, rubric-graded quizzes, and printable A4 PDF study handouts in English and Filipino.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('aralin-theme');
    var dark = saved === 'dark' || (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${newsreader.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
