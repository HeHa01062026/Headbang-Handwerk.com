import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { getCmsContent } from '@/lib/cms/storage';
import { BoerseApp } from './boerse-app';
import './boerse.css';

// Die Festivalbörse ist bewusst nicht in Navigation, Footer oder Sitemap des
// Vereins verlinkt und wird nicht indexiert (zusätzlich X-Robots-Tag in
// next.config.ts). Der Direktaufruf über /boerse bleibt möglich.
export const metadata: Metadata = {
  title: 'Festivalbörse – Headbang Handwerk',
  robots: { index: false, follow: false },
};

// Wie die übrigen Seiten mit Vereinsnavigation (useSearchParams im Header)
// wird die Börse dynamisch gerendert statt statisch vorgerendert.
export const dynamic = 'force-dynamic';

export default async function BoersePage() {
  const cms = await getCmsContent();

  return (
    <EditablePageShell cms={cms} isAdmin={false} mainClassName="min-h-screen bg-transparent pt-28 pb-24">
      <BoerseApp />
    </EditablePageShell>
  );
}
