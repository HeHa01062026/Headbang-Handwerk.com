import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { LiveEditableText } from '@/components/live-editable-text';
import { LiveResizableBox } from '@/components/live-resizable-box';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { resolveLiveBoxStyle, resolveLiveHtml, resolveLiveRichHtml, textParagraphHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';

export const metadata: Metadata = { title: 'Datenschutz – Headbang Handwerk' };

// Standardtexte der vier Abschnitte. Sie gelten nur, solange im CMS nichts gespeichert ist.
const PRIVACY_SECTIONS = [
  {
    title: '1. Datenschutz auf einen Blick',
    text: 'Die folgenden Hinweise geben einen einfachen Überblick darüber, was mit Ihren personenbezogenen Daten passiert, wenn Sie diese Website besuchen.',
  },
  {
    title: '2. Datenerfassung auf dieser Website',
    text: 'Wir erheben Daten, die Sie uns aktiv mitteilen (z.B. über das Kontaktformular). Diese werden ausschließlich zur Bearbeitung Ihrer Anfrage verwendet und nicht an Dritte weitergegeben.',
  },
  {
    title: '3. Hosting',
    text: 'Diese Website wird bei Vercel Inc. gehostet. Details entnehmen Sie der Datenschutzerklärung von Vercel: https://vercel.com/legal/privacy-policy',
  },
  {
    title: '4. Kontakt',
    text: 'Bei Fragen zum Datenschutz wenden Sie sich bitte an: info@headbang-handwerk.de',
  },
];

export default async function DatenschutzPage({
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
          <LiveResizableBox boxKey="privacy.title.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'privacy.title.box')} isAdmin={isAdmin} className="page-intro">
            <LiveEditableText as="h1" className="page-title" editorKey="privacy.title" initialHtml={resolveLiveHtml(liveEditor, 'privacy.title', 'Datenschutz\u00ADerklärung')} isAdmin={isAdmin} title="Datenschutz Titel" />
          </LiveResizableBox>
          <div className="legal-copy body-copy">
            {PRIVACY_SECTIONS.map((section, index) => {
              const html = resolveLiveRichHtml(
                liveEditor,
                `privacy.section.${index}.content`,
                `${textParagraphHtml(section.title, 'text-xl font-bold text-white')}${textParagraphHtml(section.text, '')}`,
              );

              // Im CMS geleerte Abschnitte sehen nur Admins (als Platzhalter zum Befüllen).
              if (!html && !isAdmin) {
                return null;
              }

              return (
                <LiveResizableBox key={index} boxKey={`privacy.section.${index}.box`} initialStyle={resolveLiveBoxStyle(liveEditor, `privacy.section.${index}.box`)} isAdmin={isAdmin} className="content-flow">
                  <LiveEditableText as="div" className="content-flow" editorKey={`privacy.section.${index}.content`} initialHtml={html} isAdmin={isAdmin} allowLists title={`Datenschutz Abschnitt ${index + 1}`} />
                </LiveResizableBox>
              );
            })}
          </div>
        </div>
    </EditablePageShell>
  );
}
