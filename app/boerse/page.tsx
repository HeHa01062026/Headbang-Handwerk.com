import type { Metadata } from 'next';
import { BoerseApp } from './boerse-app';

// Die Festivalbörse ist bewusst nicht in Navigation, Footer oder Sitemap des
// Vereins verlinkt und wird nicht indexiert (zusätzlich X-Robots-Tag in
// next.config.ts). Der Direktaufruf über /boerse bleibt möglich; /boerse ist
// der kanonische Pfad auf der Vereinsdomain.
export const metadata: Metadata = {
  title: 'Festivalbörse – Headbang Handwerk',
  robots: { index: false, follow: false },
  alternates: { canonical: 'https://www.headbang-handwerk.com/boerse' },
};

export default function BoersePage() {
  return <BoerseApp />;
}
