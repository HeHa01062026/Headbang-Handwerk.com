'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SponsorPackage } from '@/lib/types';
import { formatPrice } from '@/lib/utils';

interface CheckoutClientProps {
  sponsorPackages: SponsorPackage[];
}

export function CheckoutClient({ sponsorPackages }: CheckoutClientProps) {
  const params = useSearchParams();
  const packageId = params.get('package') || 'silber';
  const fallbackPackage = sponsorPackages.find((pkg) => pkg.highlighted) ?? sponsorPackages[0];
  const pkg = sponsorPackages.find((p) => p.id === packageId) ?? fallbackPackage;
  const [loading, setLoading] = useState(false);
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');

  if (!pkg) {
    return (
      <main className="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        <div className="site-shell page-column">
          <div className="page-intro">
            <h1 className="page-title">Derzeit sind keine Sponsoring-Pakete verfügbar.</h1>
            <p className="body-copy-lg">Bitte kontaktiert uns direkt, damit wir euch ein individuelles Angebot erstellen können.</p>
            <div><Button href="/kontakt">Kontakt aufnehmen</Button></div>
          </div>
        </div>
      </main>
    );
  }

  const handleCheckout = async () => {
    setLoading(true);

    try {
      const res = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId: pkg.id, company, email }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'checkout-failed');
      }

      if (data.url) {
        window.location.href = data.url;
        return;
      }

      throw new Error('checkout-failed');
    } catch (error) {
      const message = error instanceof Error && error.message
        ? error.message
        : 'Fehler beim Starten der Zahlung. Bitte kontaktiert uns direkt.';

      alert(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
      <div className="site-shell page-column page-stack">
        <div className="page-intro">
          <h1 className="page-title">
            Paket <span>{pkg.name}</span> buchen
          </h1>
        </div>

        {/* Der Paketname steht schon im Seitentitel – in der Box genügen Leistungen und Preis. */}
        <div className="mx-auto w-full max-w-2xl">
        <div className="section-shell content-box mb-8">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="card-title">Enthaltene Leistungen</h2>
            <span className="text-2xl font-bold leading-tight text-[color:var(--text-heading)]">{formatPrice(pkg.price)}</span>
          </div>
          <ul className="space-y-2">
            {pkg.features.map((f) => (
              <li key={f} className="body-copy flex items-start gap-2">
                <span className="mt-0.5 text-[color:var(--color-accent)]">✓</span> {f}
              </li>
            ))}
          </ul>
        </div>

        <div className="mb-8 space-y-4">
          <div>
            <label className="body-copy mb-1.5 block">Unternehmensname</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="body-copy w-full rounded-lg border border-[color:var(--color-border)] bg-black/30 px-4 py-2.5 transition-colors placeholder:text-[#9b8570] focus:border-[color:var(--color-accent)] focus:outline-none"
              placeholder="Mustermann GmbH"
            />
          </div>
          <div>
            <label className="body-copy mb-1.5 block">E-Mail</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="body-copy w-full rounded-lg border border-[color:var(--color-border)] bg-black/30 px-4 py-2.5 transition-colors placeholder:text-[#9b8570] focus:border-[color:var(--color-accent)] focus:outline-none"
              placeholder="rechnung@unternehmen.de"
            />
          </div>
        </div>

        <Button onClick={handleCheckout} className="w-full" disabled={loading}>
          {loading ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> Weiterleitung zu Stripe...</>
          ) : (
            `Jetzt bezahlen – ${formatPrice(pkg.price)}`
          )}
        </Button>

        <p className="mt-4 text-center text-sm leading-6 text-[color:var(--text-copy)]">
          Sichere Zahlung via Stripe. Nach Zahlungseingang erhaltet ihr eine Bestätigung per E-Mail.
        </p>
        </div>
      </div>
    </main>
  );
}