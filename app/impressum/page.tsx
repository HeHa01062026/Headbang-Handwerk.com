import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { LiveEditableText } from '@/components/live-editable-text';
import { LiveResizableBox } from '@/components/live-resizable-box';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { resolveLiveBoxStyle, resolveLiveHtml, resolveLiveRichHtml, textParagraphHtml, trimLiveHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';

export const metadata: Metadata = { title: 'Impressum – Headbang Handwerk' };

export default async function ImpressumPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const cms = await getCmsContent();
  const isAuthenticatedAdmin = await isAdminAuthenticated();
  const isAdmin = isAuthenticatedAdmin && params?.view !== 'user';
  const liveEditor = cms.site.liveEditor;

  // Ohne im CMS gepflegte Angaben zeigt die Seite nur den Vereinsnamen – keine Platzhalter in eckigen Klammern.
  const hasCompanyDetails = Boolean(trimLiveHtml(liveEditor.richText['imprint.company.content'] ?? ''));
  const hasNote = Boolean(trimLiveHtml(liveEditor.richText['imprint.note'] ?? ''));

  return (
    <EditablePageShell cms={cms} isAdmin={isAdmin} mainClassName="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        <div className="page-column page-stack">
          <LiveResizableBox boxKey="imprint.title.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'imprint.title.box')} isAdmin={isAdmin} className="page-intro">
            <LiveEditableText as="h1" className="page-title" editorKey="imprint.title" initialHtml={resolveLiveHtml(liveEditor, 'imprint.title', 'Impressum')} isAdmin={isAdmin} title="Impressum Titel" />
          </LiveResizableBox>
          <div className="legal-copy body-copy">
            <LiveResizableBox boxKey="imprint.company.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'imprint.company.box')} isAdmin={isAdmin} className="content-flow">
              <LiveEditableText as="div" className="content-flow" editorKey="imprint.company.content" initialHtml={resolveLiveRichHtml(liveEditor, 'imprint.company.content', `${textParagraphHtml('Angaben gemäß § 5 TMG', 'text-xl font-bold text-white')}${textParagraphHtml('Headbang Handwerk', '')}`)} isAdmin={isAdmin} allowLists title="Impressum Angaben" />
            </LiveResizableBox>
            <LiveResizableBox boxKey="imprint.contact.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'imprint.contact.box')} isAdmin={isAdmin} className="content-flow">
              <LiveEditableText as="div" className="content-flow" editorKey="imprint.contact.content" initialHtml={resolveLiveRichHtml(liveEditor, 'imprint.contact.content', `${textParagraphHtml('Kontakt', 'text-xl font-bold text-white')}${textParagraphHtml('E-Mail: info@headbang-handwerk.de', '')}`)} isAdmin={isAdmin} allowLists title="Impressum Kontakt" />
            </LiveResizableBox>
            <LiveResizableBox boxKey="imprint.liability.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'imprint.liability.box')} isAdmin={isAdmin} className="content-flow">
              <LiveEditableText as="div" className="content-flow" editorKey="imprint.liability.content" initialHtml={resolveLiveRichHtml(liveEditor, 'imprint.liability.content', `${textParagraphHtml('Haftung für Inhalte', 'text-xl font-bold text-white')}${textParagraphHtml('Als Diensteanbieter sind wir gemäß § 7 Abs.1 TMG für eigene Inhalte auf diesen Seiten nach den allgemeinen Gesetzen verantwortlich. Nach §§ 8 bis 10 TMG sind wir als Diensteanbieter jedoch nicht unter der Verpflichtung, übermittelte oder gespeicherte fremde Informationen zu überwachen oder nach Umständen zu forschen, die auf eine rechtswidrige Tätigkeit hinweisen.', '')}`)} isAdmin={isAdmin} allowLists title="Impressum Haftung" />
            </LiveResizableBox>
            {/* Der Hinweis erscheint öffentlich nur, wenn im CMS wirklich einer gepflegt ist. Früher stand hier
                für alle Besucher die Arbeitsanweisung „Bitte ersetze die Platzhalter …“. */}
            {isAdmin || hasNote ? (
              <LiveResizableBox boxKey="imprint.note.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'imprint.note.box')} isAdmin={isAdmin} className="content-flow">
                <LiveEditableText as="div" className="body-copy" editorKey="imprint.note" initialHtml={resolveLiveRichHtml(liveEditor, 'imprint.note', '')} isAdmin={isAdmin} title="Impressum Hinweis (optional)" />
              </LiveResizableBox>
            ) : null}
            {isAdmin && !hasCompanyDetails ? (
              <p className="rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-200">
                Nur für Admins sichtbar: Im Impressum fehlen noch Name und Anschrift des Vereins bzw. der vertretungsberechtigten Person. Bitte oben unter „Angaben gemäß § 5 TMG“ eintragen.
              </p>
            ) : null}
          </div>
        </div>
    </EditablePageShell>
  );
}
