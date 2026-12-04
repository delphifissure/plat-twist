import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Homecoming: homes near Frederick, MD before they are listed',
  description: 'A map of homes that are not for sale yet. Built from county plans, land records and terrain data around Frederick, Maryland.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="brand">
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
              <path d="M3 6 L15 3 L23 9 L20 22 L6 20 Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
              <path d="M9 14 L13 9 L17 14 V18 H9 Z" fill="currentColor" />
            </svg>
            <span>Homecoming</span>
          </Link>
          <span className="tagline">Homes near Frederick, MD before they are listed</span>
          <nav><Link href="/">Map</Link><Link href="/updates">Updates</Link><Link href="/about">How it works</Link></nav>
        </header>
        {children}
      </body>
    </html>
  );
}
