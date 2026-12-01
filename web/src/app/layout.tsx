import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TillFX — Scam-Proof Multi-Currency Checkout & Supplier Agent on Celo',
  description:
    'Embeddable cNGN/USDT & Nigerian bank checkout paired with a 5-layer scam-proof AI supplier-pay agent on Celo Mainnet.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
