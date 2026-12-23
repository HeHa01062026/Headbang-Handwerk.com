import type { Metadata } from 'next';
import { SiteNavigation } from '@/components/site-navigation';
import { Footer } from '@/components/footer';
import { groupPartners } from '@/lib/partners';
import { Button } from '@/components/ui/button';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { getCmsContent } from '@/lib/cms/storage';

export const metadata: Metadata = { title: 'Danke – Headbang Handwerk' };

export default async function DankePage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const cms = await getCmsContent();
  const params = searchParams ? await searchParams : undefined;
  const isAuthenticatedAdmin = await isAdminAuthenticated();
  const isAdmin = isAuthenticatedAdmin && params?.view !== 'user';

  return (
    <>
      <SiteNavigation
        links={cms.site.navigationLinks}
        ctaLabel={cms.site.navigationCtaLabel}
        ctaHref={cms.site.navigationCtaHref}
      />
      <main className="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        {/* Oben in der Seitenspalte wie alle anderen Seiten – nicht in einer schmalen, vertikal zentrierten Spalte. */}
        <div className="site-shell page-column">
        <div className="page-intro">
          <div className="text-6xl">🤘</div>
          <h1 className="page-title">
            Danke für dein{' '}
            <span>Sponsoring!</span>
          </h1>
          <p className="body-copy-lg">
            Zahlung erfolgreich! Wir freuen uns riesig über deine Unterstützung. Du erhältst in
            Kürze eine Bestätigung per E-Mail.
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Button href="/">Zur Startseite</Button>
            <Button href="/kontakt" variant="secondary">Kontakt aufnehmen</Button>
          </div>
        </div>
        </div>
      </main>
      <Footer content={cms.site.footer} isAdmin={isAdmin} liveEditor={cms.site.liveEditor} contactEmail={cms.site.contact.email} sponsorGroups={groupPartners(cms.site.partners, cms.site.sponsorPackages).footerSponsorGroups} />
    </>
  );
}
