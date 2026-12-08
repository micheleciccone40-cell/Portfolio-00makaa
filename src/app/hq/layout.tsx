import type { Metadata } from 'next';
import './hq.css';

export const metadata: Metadata = {
  title: 'HQ — Dashboard Personale',
  description: 'Area privata di gestione progetti e incassi.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function HqLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className="hq-root">{children}</div>;
}
