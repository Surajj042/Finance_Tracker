import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: 'swap',
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "FinSpace - Premium Dashboard",
  description: "A premium, sophisticated personal finance tracker",
  manifest: '/manifest.json',
  icons: {
    icon: '/brand/favicon.svg',
    apple: '/brand/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'FinSpace',
  },
};

import { ThemeProvider } from "@/components/theme-provider";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { getUiPreferencesFromCookies } from "@/lib/ui-preferences";
import { Toaster } from "@/components/ui/sonner";
import { MobileKeyboardHelper } from "@/components/mobile-keyboard-helper";
import { BackendWarmup } from "@/components/backend-warmup";
import { apiUrl } from "@/lib/api/client";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const uiPrefs = await getUiPreferencesFromCookies();
  // Cookie values are user-controlled; only a plain non-default hex color may reach the <style> tag.
  const rawAccent = /^#[0-9a-fA-F]{3,8}$/.test(uiPrefs.accent || '') ? uiPrefs.accent! : '';
  const isCustomAccent = Boolean(rawAccent && !['#2563eb', '#5b8cff', '#1d4ed8', '#1b47c7'].includes(rawAccent.toLowerCase()));
  const accentColor = isCustomAccent ? rawAccent : '';
  const compactDensity = Boolean(uiPrefs.compact);
  const reducedMotion = Boolean(uiPrefs.reducedMotion);
  const currency = uiPrefs.currency || 'NPR';
  const numberFormatting = uiPrefs.numberFormatting || 'comma';
  const decimalPrecision = uiPrefs.decimalPrecision || '2';
  const budgetWarningThreshold = uiPrefs.budgetWarningThreshold ?? 80;
  const defaultReportingPeriod = uiPrefs.defaultReportingPeriod || 'month';
  const notifications = uiPrefs.notifications;
  const privacy = uiPrefs.privacy;
  const budgetCycle = uiPrefs.budgetCycle;

  const initialPreferences = {
    accentColor,
    compactDensity,
    reducedMotion,
    currency,
    numberFormatting,
    decimalPrecision,
    budgetWarningThreshold,
    defaultReportingPeriod,
    notifications,
    privacy,
    privacyMask: Boolean(uiPrefs.privacy?.privacyMask),
    budgetCycle,
  };

  return (
    <html 
      lang="en" 
      className={`${inter.variable} antialiased h-full`} 
      data-density={compactDensity ? "compact" : undefined}
      data-reduced-motion={reducedMotion ? "true" : undefined}
      suppressHydrationWarning
    >
      {accentColor ? (
        <head>
          <style
            dangerouslySetInnerHTML={{
              __html: `:root, .dark, [data-theme] { --primary: ${accentColor} !important; --ring: ${accentColor} !important; }`,
            }}
          />
        </head>
      ) : null}
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-primary/30 selection:text-primary-foreground">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <PreferencesProvider initialPreferences={initialPreferences}>
            <BackendWarmup apiUrl={apiUrl} />
            <MobileKeyboardHelper />
            {children}
            <Toaster position="top-right" richColors />
          </PreferencesProvider>
        </ThemeProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
