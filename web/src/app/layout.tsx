import type { Metadata, Viewport } from 'next';
import { DM_Sans, Inter, JetBrains_Mono } from 'next/font/google';
import { TillFXAuthProvider } from '@/components/auth-provider';
import { TillFXThemeProvider } from '@/components/theme-provider';
import './globals.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'TillFX — Naira and stablecoins, both ways. Built on Celo.',
    template: '%s — TillFX',
  },
  description:
    'Embeddable multi-currency checkout, non-custodial Altana USD₮ treasury, and 5-layer scam-proof AI supplier bill-pay on Celo Mainnet.',
};

export const viewport: Viewport = {
  themeColor: '#fafaf7',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('tillfx_theme');if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark');document.documentElement.style.colorScheme='dark';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${dmSans.variable} ${inter.variable} ${mono.variable} scroll-smooth`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg)] font-sans text-[var(--ink)] antialiased">
        <TillFXThemeProvider>
          <TillFXAuthProvider>{children}</TillFXAuthProvider>
        </TillFXThemeProvider>
      </body>
    </html>
  );
}
