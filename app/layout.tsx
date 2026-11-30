import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

const productionUrl = new URL(
  process.env.APP_URL ?? "http://localhost:3000",
);

export const metadata: Metadata = {
  metadataBase: productionUrl,
  title: "Macro Environment Monitor",
  description: "A disciplined weekly macro scorecard for U.S. equity investors.",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [{ url: "/favicon.svg?v=2", type: "image/svg+xml" }],
    shortcut: "/favicon.svg?v=2",
  },
  openGraph: {
    title: "Macro Environment Monitor",
    description: "A disciplined weekly macro scorecard for U.S. equity investors.",
    type: "website",
    url: "/",
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var saved=localStorage.getItem("macro-monitor-theme-v1");var mode=saved==="light"||saved==="dark"||saved==="auto"?saved:"auto";var prefersDark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var theme=mode==="auto"?(prefersDark?"dark":"light"):mode;document.documentElement.dataset.themeMode=mode;document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;}catch(e){document.documentElement.dataset.themeMode="auto";document.documentElement.dataset.theme="dark";document.documentElement.style.colorScheme="dark";}})();`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
