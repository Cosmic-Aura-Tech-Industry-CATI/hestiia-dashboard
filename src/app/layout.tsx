import type { Metadata } from 'next';
import { Cinzel, Plus_Jakarta_Sans } from 'next/font/google';
import '../index.css';

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-cinzel',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Hestiia Restaurant — Admin Dashboard',
  description: 'DIMISI Technologies - Hestiia Restaurant Management Admin Dashboard',
  icons: {
    icon: '/brand-icon.jpg?v=3',
    shortcut: '/favicon.ico?v=3',
    apple: '/brand-icon.jpg?v=3',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${cinzel.variable} ${plusJakartaSans.variable}`}>
      <body className="bg-charcoal-950 text-warmwhite antialiased selection:bg-gold selection:text-charcoal-950 font-sans">
        {children}
      </body>
    </html>
  );
}
