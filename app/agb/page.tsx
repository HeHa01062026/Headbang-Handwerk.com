import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { LiveEditableText } from '@/components/live-editable-text';
import { LiveResizableBox } from '@/components/live-resizable-box';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { resolveLiveBoxStyle, resolveLiveHtml, resolveLiveRichHtml, textParagraphHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';

export const metadata: Metadata = { title: 'AGB – Headbang Handwerk' };

// Standardtexte der vier Abschnitte. Sie gelten nur, solange im CMS nichts gespeichert ist.
const TERMS_SECTIONS = [
  {
    title: '§ 1 Geltungsbereich',
    text: 'Diese Allgemeinen Geschäftsbedingungen gelten für alle Verträge, die über die Website headbang-handwerk.com abgeschlossen werden.',
  },
  {
    title: '§ 2 Vertragsschluss',
    text: 'Mit der Buchung eines Sponsoring-Pakets oder einer Bannerfläche kommt ein verbindlicher Vertrag zwischen dem Kunden und Headbang Handwerk zustande.',
  },
  {
    title: '§ 3 Zahlung',
    text: 'Die Zahlung erfolgt per Stripe (Kreditkarte, SEPA). Die Zahlungsabwicklung unterliegt den AGB von Stripe Inc.',
  },
  {
    title: '§ 4 Spendenquittung und Zahlungsbestätigung',
    text: 'Headbang Handwerk ist als gemeinnütziger Verein anerkannt. Für Spenden stellt der Verein auf Wunsch eine Zuwendungsbestätigung (Spendenquittung) aus. Zahlungen für Sponsoring und Merchandise sind keine Spenden, weil ihnen eine Gegenleistung gegenübersteht; dafür gibt es auf Wunsch eine Zahlungsbestätigung.',
  },
];

export default async function AGBPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const cms = await getCmsContent();
  const isAuthenticatedAdmin = await isAdminAuthenticated();
  const isAdmin = isAuthenticatedAdmin && params?.view !== 'user';
  const liveEditor = cms.site.liveEditor;

  return (
    <EditablePageShell cms={cms} isAdmin={isAdmin} mainClassName="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        <div className="page-column page-stack">
          <LiveResizableBox boxKey="terms.title.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'terms.title.box')} isAdmin={isAdmin} className="page-intro">
            <LiveEditableText as="h1" className="page-title" editorKey="terms.title" initialHtml={resolveLiveHtml(liveEditor, 'terms.title', 'Allgemeine Geschäfts\u00ADbedingungen')} isAdmin={isAdmin} title="AGB Titel" />
          </LiveResizableBox>
          <div className="legal-copy body-copy">
            {TERMS_SECTIONS.map((section, index) => {
              const html = resolveLiveRichHtml(
                liveEditor,
                `terms.section.${index}.content`,
                `${textParagraphHtml(section.title, 'text-xl font-bold text-white')}${textParagraphHtml(section.text, '')}`,
              );

              // Im CMS geleerte Abschnitte sehen nur Admins (als Platzhalter zum Befüllen).
              if (!html && !isAdmin) {
                return null;
              }

              return (
                <LiveResizableBox key={index} boxKey={`terms.section.${index}.box`} initialStyle={resolveLiveBoxStyle(liveEditor, `terms.section.${index}.box`)} isAdmin={isAdmin} className="content-flow">
                  <LiveEditableText as="div" className="content-flow" editorKey={`terms.section.${index}.content`} initialHtml={html} isAdmin={isAdmin} allowLists title={`AGB Abschnitt ${index + 1}`} />
                </LiveResizableBox>
              );
            })}
          </div>
        </div>
    </EditablePageShell>
  );
}
