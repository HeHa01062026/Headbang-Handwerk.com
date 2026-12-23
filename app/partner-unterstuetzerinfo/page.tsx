import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { LiveEditableText } from '@/components/live-editable-text';
import { LiveResizableBox } from '@/components/live-resizable-box';
import { Button } from '@/components/ui/button';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { resolveLiveBoxStyle, resolveLiveHtml, resolveLiveRichHtml, trimLiveHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';

export const metadata: Metadata = {
  title: 'Partner & Unterstützer – Headbang Handwerk',
};

export default async function PartnerInfoPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const cms = await getCmsContent();
  const isAuthenticatedAdmin = await isAdminAuthenticated();
  const isAdmin = isAuthenticatedAdmin && params?.view !== 'user';
  const liveEditor = cms.site.liveEditor;

  const hasBody = Boolean(trimLiveHtml(liveEditor.richText['partnerInfo.body'] ?? ''));

  return (
    <EditablePageShell cms={cms} isAdmin={isAdmin} mainClassName="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
      <div className="page-column page-stack">
        {/* Die Standardtexte sind echte Besuchertexte. Vorher standen hier öffentlich Arbeitsanweisungen
            an die Redaktion („Hier könnt ihr … in der Admin-Ansicht pflegen“). */}
        <LiveResizableBox boxKey="partnerInfo.intro.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'partnerInfo.intro.box')} isAdmin={isAdmin} className="page-intro">
          <LiveEditableText as="h1" className="page-title" editorKey="partnerInfo.title" initialHtml={resolveLiveHtml(liveEditor, 'partnerInfo.title', 'Infos für Partner und Unterstützer')} isAdmin={isAdmin} title="Partnerinfo Titel" normalizeTypography />
          <LiveEditableText as="div" className="body-copy-lg" editorKey="partnerInfo.lead" initialHtml={resolveLiveHtml(liveEditor, 'partnerInfo.lead', 'Ihr wollt Headbang Handwerk als Betrieb, Partner oder Unterstützer begleiten? Hier findet ihr den passenden Weg zu uns.')} isAdmin={isAdmin} title="Partnerinfo Lead" normalizeTypography />
          <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button href="/sponsoren">Sponsoringpakete ansehen</Button>
            <Button href="/formular" variant="secondary">Mitglied werden</Button>
            <Button href="/kontakt" variant="secondary">Kontakt aufnehmen</Button>
          </div>
        </LiveResizableBox>

        {/* Der Inhaltskasten erscheint öffentlich erst, wenn im CMS Text gepflegt ist. */}
        {isAdmin || hasBody ? (
          <LiveResizableBox boxKey="partnerInfo.body.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'partnerInfo.body.box')} isAdmin={isAdmin} className="section-shell content-box">
            <LiveEditableText as="div" className="body-copy-lg space-y-5" editorKey="partnerInfo.body" initialHtml={resolveLiveRichHtml(liveEditor, 'partnerInfo.body', '')} isAdmin={isAdmin} title="Partnerinfo Inhalt: Leistungen, Gegenleistungen, Ablauf der Zusammenarbeit" normalizeTypography allowLists />
          </LiveResizableBox>
        ) : null}
      </div>
    </EditablePageShell>
  );
}