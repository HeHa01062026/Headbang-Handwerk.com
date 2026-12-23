import type { Metadata } from 'next';
import { ContactForm } from '@/components/contact-form';
import { EditablePageShell } from '@/components/editable-page-shell';
import { LiveEditableText } from '@/components/live-editable-text';
import { LiveResizableBox } from '@/components/live-resizable-box';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { resolveLiveBoxStyle, resolveLiveHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';
import { Mail, Instagram, Facebook } from 'lucide-react';
import { updateContactInfoAction } from './actions';

export const metadata: Metadata = {
  title: 'Kontakt – Headbang Handwerk',
};

const CONTACT_ICON_CLASS = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(180deg,rgba(38,26,19,0.92)_0%,rgba(18,12,8,0.72)_100%)] ring-1 ring-white/8';

export default async function KontaktPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string; adminSaved?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const cms = await getCmsContent();
  const isAuthenticatedAdmin = await isAdminAuthenticated();
  const isAdmin = isAuthenticatedAdmin && params?.view !== 'user';
  const contact = cms.site.contact;
  const liveEditor = cms.site.liveEditor;
  const instagramLink = cms.site.footer.socialLinks.find((item) => item.platform === 'instagram')?.href || '#';
  const facebookLink = cms.site.footer.socialLinks.find((item) => item.platform === 'facebook')?.href || '#';

  return (
    <EditablePageShell cms={cms} isAdmin={isAdmin} mainClassName="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        <div className="page-column">
          {isAdmin ? (
            <section className="mb-10 rounded-[1.8rem] border border-[color:var(--color-border)]/70 bg-[linear-gradient(180deg,rgba(22,14,10,0.88)_0%,rgba(10,7,5,0.82)_100%)] p-6 shadow-[0_18px_40px_rgba(0,0,0,0.22)]">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[color:var(--color-accent-soft)]">Kontakt Daten</p>
                  <h2 className="mt-2 text-2xl font-black text-white">Mailadresse, Insta und Formulartitel pflegen</h2>
                </div>
                {params?.adminSaved ? <p className="rounded-xl border border-green-500/30 bg-green-950/40 px-4 py-3 text-sm font-semibold text-green-200">Kontaktdaten gespeichert.</p> : null}
              </div>
              <form action={updateContactInfoAction} className="mt-6 grid gap-4 lg:grid-cols-2">
                <input name="contactEmail" defaultValue={contact.email} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="instagramUrl" defaultValue={instagramLink} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="contactInstagramLabel" defaultValue={contact.instagramLabel} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="contactFacebookLabel" defaultValue={contact.facebookLabel} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="contactFormTitle" defaultValue={contact.formTitle} className="lg:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <div className="lg:col-span-2 flex justify-end">
                  <button type="submit" className="rounded-xl bg-[color:var(--color-accent)] px-5 py-3 text-sm font-black text-black transition hover:brightness-110">Kontaktdaten speichern</button>
                </div>
              </form>
            </section>
          ) : null}

          {/* Aufbau wie auf den anderen Seiten: Titel und Einleitung mittig über der Seite, darunter der Inhalt.
              Vorher stand der Seitentitel in einer schmalen Seitenspalte und wurde mitten im Wort umbrochen. */}
          <div className="page-stack">
            <LiveResizableBox boxKey="contact.info.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'contact.info.box')} isAdmin={isAdmin} className="page-intro">
              <h1 className="page-title">
                <LiveEditableText as="span" className="inline" editorKey="contact.title" initialHtml={resolveLiveHtml(liveEditor, 'contact.title', contact.title)} isAdmin={isAdmin} title="Kontakt Titel" />
              </h1>
              <LiveEditableText as="div" className="body-copy-lg" editorKey="contact.lead" initialHtml={resolveLiveHtml(liveEditor, 'contact.lead', contact.lead)} isAdmin={isAdmin} title="Kontakt Einleitung" />

              <ul className="flex flex-col items-center gap-x-8 gap-y-3 sm:flex-row sm:flex-wrap sm:justify-center">
                <li>
                  <a href={`mailto:${contact.email}`} className="link-copy flex items-center gap-3 break-all transition-colors">
                    <span className={CONTACT_ICON_CLASS}><Mail className="h-4 w-4 text-[color:var(--color-accent)]" /></span>
                    {contact.email}
                  </a>
                </li>
                <li>
                  <a href={instagramLink} className="link-copy flex items-center gap-3 transition-colors">
                    <span className={CONTACT_ICON_CLASS}><Instagram className="h-4 w-4 text-[color:var(--color-accent)]" /></span>
                    <LiveEditableText as="span" className="inline" editorKey="contact.instagramLabel" initialHtml={resolveLiveHtml(liveEditor, 'contact.instagramLabel', contact.instagramLabel)} isAdmin={isAdmin} title="Kontakt Instagram Label" />
                  </a>
                </li>
                <li>
                  <a href={facebookLink} className="link-copy flex items-center gap-3 transition-colors">
                    <span className={CONTACT_ICON_CLASS}><Facebook className="h-4 w-4 text-[color:var(--color-accent)]" /></span>
                    <LiveEditableText as="span" className="inline" editorKey="contact.facebookLabel" initialHtml={resolveLiveHtml(liveEditor, 'contact.facebookLabel', contact.facebookLabel)} isAdmin={isAdmin} title="Kontakt Facebook Label" />
                  </a>
                </li>
              </ul>
            </LiveResizableBox>

            <LiveResizableBox boxKey="contact.form.box" initialStyle={resolveLiveBoxStyle(liveEditor, 'contact.form.box')} isAdmin={isAdmin} className="section-shell content-box mx-auto max-w-3xl">
              <LiveEditableText as="h2" className="section-title mb-6 text-center" editorKey="contact.formTitle" initialHtml={resolveLiveHtml(liveEditor, 'contact.formTitle', contact.formTitle)} isAdmin={isAdmin} title="Kontakt Formular Titel" />
              <ContactForm />
            </LiveResizableBox>
          </div>
        </div>
    </EditablePageShell>
  );
}
