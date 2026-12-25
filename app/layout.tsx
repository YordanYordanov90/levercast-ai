import { clerkRoutes } from '@/lib/clerk-routes'
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { ClerkProvider } from '@clerk/nextjs';
import { THEME_STORAGE_KEY } from "@/lib/theme-constants";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Levercast",
  description: "Draft, review and publish text posts to LinkedIn and X.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn("h-full", geistSans.variable, geistMono.variable)}
      suppressHydrationWarning
    >
      <head>
        {/* 
          SECURITY: This inline script is safe because:
          1. It only reads from localStorage and sets CSS classes/colorScheme
          2. No user input is interpolated - THEME_STORAGE_KEY is a compile-time constant
          3. Wrapped in try/catch to fail gracefully
          4. No DOM manipulation beyond classList/style on documentElement
          Consider using next/script with strategy="beforeInteractive" if refactoring.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k=${JSON.stringify(
              THEME_STORAGE_KEY,
            )};var t=localStorage.getItem(k);var d=t!=='light';var el=document.documentElement;if(d){el.classList.add('dark');el.style.colorScheme='dark';}else{el.classList.remove('dark');el.style.colorScheme='light';}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full font-sans antialiased flex flex-col bg-background text-foreground">
        <ClerkProvider
          {...clerkRoutes}
          appearance={{
            variables: {
              colorPrimary: 'var(--primary)',
              colorPrimaryForeground: 'var(--primary-foreground)',
              colorBackground: 'var(--card)',
              colorForeground: 'var(--foreground)',
              colorInput: 'var(--background)',
              colorInputForeground: 'var(--foreground)',
              colorMuted: 'var(--muted)',
              colorMutedForeground: 'var(--muted-foreground)',
              colorNeutral: 'var(--foreground)',
              colorBorder: 'var(--border)',
              colorRing: 'var(--ring)',
              fontFamily: 'var(--font-geist-sans), sans-serif',
              borderRadius: 'var(--radius)',
            },
            elements: {
              profileSectionPrimaryButton: { color: 'var(--ember)' },
              menuButtonEllipsis: { color: 'var(--muted-foreground)' },
              formFieldInput: {
                borderColor: 'var(--input)',
                minHeight: '2.5rem',
                fontSize: '1rem',
              },
              socialButtonsBlockButton: { minHeight: '2.5rem', borderColor: 'var(--input)' },
              formButtonPrimary: { minHeight: '2.5rem' },
              formFieldAction: { color: 'var(--ember)' },
              footerActionLink: { color: 'var(--ember)' },
            },
          }}
        >
          <ThemeProvider>
            {children}
            <Toaster />
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}