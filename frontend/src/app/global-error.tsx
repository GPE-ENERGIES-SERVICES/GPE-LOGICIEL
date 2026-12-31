"use client";

import { PageError } from "@/components/PageError";
import { THEME_SCRIPT } from "@/lib/theme";

import "./globals.css";

/** The frame itself crashed (menu, session): it replaces the whole document. */
export default function SoftwareCrashed({ error }: { error: unknown }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <PageError error={error} />
      </body>
    </html>
  );
}
