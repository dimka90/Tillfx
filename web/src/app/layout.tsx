import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import { TillFXAuthProvider } from '@/components/auth-provider';
import './globals.css';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'TillFX — Naira and USD₮, both ways. Built on Celo.',
    template: '%s — TillFX',
  },
  description:
    'Embeddable multi-currency checkout, non-custodial Altana USD₮ treasury, and 5-layer scam-proof AI supplier bill-pay on Celo Mainnet.',
};

export const viewport: Viewport = {
  themeColor: '#fafaf7',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${jakarta.variable} ${mono.variable} scroll-smooth`}
    >
      <body className="min-h-screen bg-[var(--bg)] font-sans text-[var(--ink)] antialiased">
        <TillFXAuthProvider>{children}</TillFXAuthProvider>
      </body>
    </html>
  );
}
