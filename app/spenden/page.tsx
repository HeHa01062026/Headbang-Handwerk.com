import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { LiveEditableText } from '@/components/live-editable-text';
import { LiveResizableBox } from '@/components/live-resizable-box';
import { Button } from '@/components/ui/button';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { resolveLiveBoxStyle, resolveLiveHtml, resolveLiveRichHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';

function normalizeHeadingHtml(html: string) {
  return html
    .replace(/<(\/?)div\b[^>]*>/gi, '<$1span>')
    .replace(/<(\/?)p\b[^>]*>/gi, '<$1span>');
}

// Einheitlicher Fließtext in allen vier Kästen: gleiche Größe, gleicher Absatzabstand, egal ob der
// Editor <div> oder <p> als Absatz gespeichert hat.
const BODY_CLASS = 'body-copy mt-4 [&>div+div]:mt-3 [&>p+p]:mt-3 [&>div+p]:mt-3 [&>p+div]:mt-3';

export const metadata: Metadata = {
  title: 'Spenden – Headbang Handwerk',
  description: 'Informationen rund um Spendenmöglichkeiten für Headbang Handwerk e.V.',
};

export default async function SpendenPage({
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
        <LiveResizableBox boxKey="donation.intro.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'donation.intro.box')} isAdmin={isAdmin} className="page-intro">
          <LiveEditableText as="h1" className="page-title" editorKey="donation.title" initialHtml={resolveLiveHtml(liveEditor, 'donation.title', 'Spenden')} isAdmin={isAdmin} title="Spenden Titel" normalizeTypography />
          <LiveEditableText as="div" className="body-copy-lg" editorKey="donation.lead" initialHtml={resolveLiveHtml(liveEditor, 'donation.lead', 'Mit eurer Spende helft ihr uns dabei, Headbang Handwerk weiter aufzubauen, Veranstaltungen vorzubereiten und das Handwerk dort sichtbar zu machen, wo Menschen wirklich hinschauen.')} isAdmin={isAdmin} title="Spenden Einleitung" normalizeTypography />
        </LiveResizableBox>

        {/* Vier gleichrangige Kästen im 2×2-Raster, je Reihe gleich hoch (fill). Vorher stand ein schmaler,
            hoher Kasten neben einem kurzen – links blieb ein großes Loch. Das Spendenkonto steht zuerst,
            weil es die Information ist, für die man die Seite aufruft. */}
        <div className="grid gap-6 md:grid-cols-2">
          <LiveResizableBox fill boxKey="donation.transparency.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'donation.transparency.box')} isAdmin={isAdmin} className="section-shell content-box">
            <LiveEditableText as="h2" className="section-title" editorKey="donation.transparencyTitle" initialHtml={resolveLiveHtml(liveEditor, 'donation.transparencyTitle', 'Spendenkonto')} isAdmin={isAdmin} title="Spenden Transparenz Titel" normalizeTypography />
            <LiveEditableText as="div" className={BODY_CLASS} editorKey="donation.transparencyBody" initialHtml={resolveLiveRichHtml(liveEditor, 'donation.transparencyBody', '<p>Unsere Bankverbindung nennen wir euch gern auf Anfrage über das Kontaktformular.</p><p>Als gemeinnützig anerkannter Verein stellen wir für eure Spende eine Spendenquittung aus. Schickt uns dafür bitte eure Kontaktdaten.</p>')} isAdmin={isAdmin} title="Spenden Transparenz Text" normalizeTypography allowLists />
          </LiveResizableBox>

          <LiveResizableBox fill boxKey="donation.status.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'donation.status.box')} isAdmin={isAdmin} className="section-shell content-box">
            <LiveEditableText as="h2" className="section-title" editorKey="donation.statusTitle" initialHtml={normalizeHeadingHtml(resolveLiveRichHtml(liveEditor, 'donation.statusTitle', 'Was eure Unterstützung ermöglicht'))} isAdmin={isAdmin} title="Spenden Status Titel" normalizeTypography />
            <LiveEditableText as="div" className={BODY_CLASS} editorKey="donation.statusBody" initialHtml={resolveLiveRichHtml(liveEditor, 'donation.statusBody', '<p>Mit eurer Unterstützung ermöglicht ihr unter anderem:</p><ul><li>neue Projekte zur Nachwuchsgewinnung</li><li>Mitmachaktionen auf Festivals und Veranstaltungen</li><li>moderne Berufsorientierung</li><li>neue Kooperationen zwischen Handwerk und Gesellschaft</li></ul>')} isAdmin={isAdmin} title="Spenden Status Text" normalizeTypography allowLists />
          </LiveResizableBox>

          <LiveResizableBox fill boxKey="donation.why.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'donation.why.box')} isAdmin={isAdmin} className="section-shell content-box">
            <LiveEditableText as="h2" className="section-title" editorKey="donation.whyTitle" initialHtml={resolveLiveHtml(liveEditor, 'donation.whyTitle', 'Warum eure Spende wichtig ist')} isAdmin={isAdmin} title="Spenden Warum Titel" normalizeTypography />
            <LiveEditableText as="div" className={BODY_CLASS} editorKey="donation.whyBody" initialHtml={resolveLiveRichHtml(liveEditor, 'donation.whyBody', '<p>Mit jeder Unterstützung schaffen wir mehr Sichtbarkeit für Berufe, Betriebe und junge Menschen, die das Handwerk live erleben sollen.</p><p>Spenden helfen uns bei Planung, Material, Präsenz auf Veranstaltungen und dem weiteren Aufbau von Headbang Handwerk.</p>')} isAdmin={isAdmin} title="Spenden Warum Text" normalizeTypography allowLists />
          </LiveResizableBox>

          {/* Ein einziger Button: Der Kasten fordert zur Kontaktaufnahme auf. Der zweite Button
              („Zu den Veranstaltungen“) führte nur zu einem Ziel, das ohnehin in der Navigation steht. */}
          <LiveResizableBox fill boxKey="donation.nextsteps.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'donation.nextsteps.box')} isAdmin={isAdmin} className="section-shell content-box flex flex-col">
            <LiveEditableText as="h2" className="section-title" editorKey="donation.nextstepsTitle" initialHtml={resolveLiveHtml(liveEditor, 'donation.nextstepsTitle', 'Schon jetzt unterstützen')} isAdmin={isAdmin} title="Spenden Nächste Schritte Titel" normalizeTypography />
            <LiveEditableText as="div" className={BODY_CLASS} editorKey="donation.nextstepsBody" initialHtml={resolveLiveRichHtml(liveEditor, 'donation.nextstepsBody', '<p>Teilt unser Projekt mit interessierten Betrieben, Unterstützern und Institutionen.</p><p>Nehmt Kontakt zu uns auf, wenn ihr Sachleistungen, Reichweite oder Partnerschaften einbringen möchtet.</p>')} isAdmin={isAdmin} title="Spenden Nächste Schritte Text" normalizeTypography allowLists />
            <div className="mt-auto pt-6">
              <Button href="/kontakt">Kontakt aufnehmen</Button>
            </div>
          </LiveResizableBox>
        </div>
      </div>
    </EditablePageShell>
  );
}