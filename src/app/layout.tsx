import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { ToastProvider } from "@/components/ui/toast";
import { GeminiAccountProvider } from "@/components/auth/gemini-account-provider";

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

const interTight = localFont({
  src: "../../public/fonts/inter-tight-latin.woff2",
  weight: "500 700",
  style: "normal",
  variable: "--font-inter-tight",
  display: "swap",
});

const inter = localFont({
  src: "../../public/fonts/inter-latin.woff2",
  weight: "400 600",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f5" },
    { media: "(prefers-color-scheme: dark)", color: "#161614" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: "Aralin: Understand fast. Retain longer.",
    template: "%s | Aralin",
  },
  description:
    "Turn PDFs and lecture notes into citation-linked summaries, spaced-repetition flashcards, rubric-graded quizzes, and printable A4 PDF study handouts in English and Filipino.",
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
      className={`${newsreader.variable} ${jakarta.variable} ${jetbrains.variable} ${interTight.variable} ${inter.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-ink antialiased overflow-x-clip">
        <ThemeProvider>
          <ToastProvider>
            <GeminiAccountProvider>{children}</GeminiAccountProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
