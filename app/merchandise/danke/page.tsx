import type { Metadata } from 'next';
import { SiteNavigation } from '@/components/site-navigation';
import { Footer } from '@/components/footer';
import { groupPartners } from '@/lib/partners';
import { Button } from '@/components/ui/button';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { getCmsContent } from '@/lib/cms/storage';
import { MERCHANDISE_SUPPORT_TEXT } from '@/lib/merchandise';
import { MerchandiseCheckoutSuccessReset } from './success-reset';

export const metadata: Metadata = { title: 'Danke für deine Bestellung – Headbang Handwerk' };

export default async function MerchandiseDankePage({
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
      <MerchandiseCheckoutSuccessReset />
      <SiteNavigation links={cms.site.navigationLinks} ctaLabel={cms.site.navigationCtaLabel} ctaHref={cms.site.navigationCtaHref} />
      <main className="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        {/* Oben in der Seitenspalte wie alle anderen Seiten – nicht in einer schmalen, vertikal zentrierten Spalte. */}
        <div className="site-shell page-column">
        <div className="page-intro">
          <div className="text-6xl">🛒</div>
          <h1 className="page-title">
            Danke für deine <span>Bestellung!</span>
          </h1>
          <p className="body-copy-lg">
            Deine Zahlung ist erfolgreich eingegangen. Wir bearbeiten deine Bestellung schnellstmöglich und senden dir die Rechnung anschließend separat per E-Mail zu.
          </p>
          <p className="body-copy rounded-[1.2rem] border border-[color:var(--color-border)]/80 bg-black/20 px-5 py-4">
            {MERCHANDISE_SUPPORT_TEXT}
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Button href="/merchandise">Zurück zum Shop</Button>
            <Button href="/kontakt" variant="secondary">Kontakt aufnehmen</Button>
          </div>
        </div>
        </div>
      </main>
      <Footer content={cms.site.footer} isAdmin={isAdmin} liveEditor={cms.site.liveEditor} contactEmail={cms.site.contact.email} sponsorGroups={groupPartners(cms.site.partners, cms.site.sponsorPackages).footerSponsorGroups} />
    </>
  );
}