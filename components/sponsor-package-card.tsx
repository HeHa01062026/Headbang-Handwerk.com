import { Check, Star } from 'lucide-react';
import { SponsorPackage } from '@/lib/types';
import { cn, formatPrice } from '@/lib/utils';
import { Button } from './ui/button';

interface SponsorPackageCardProps {
  pkg: SponsorPackage;
}

// Die Karte füllt ihre Grid-Zelle (h-full) und schiebt den Button per flex-1 nach unten: So enden alle
// Pakete einer Reihe auf derselben Höhe, egal wie viele Leistungen sie auflisten.
export function SponsorPackageCard({ pkg }: SponsorPackageCardProps) {
  return (
    <div
      className={cn(
        'relative flex h-full flex-col rounded-[1.8rem] p-6 transition-all duration-300',
        pkg.highlighted
          ? 'bg-[linear-gradient(180deg,rgba(84,36,8,0.48)_0%,rgba(18,12,8,0.34)_100%)] ring-1 ring-[color:var(--color-accent)]/35 shadow-[0_22px_56px_color-mix(in_srgb,var(--color-accent)_12%,transparent)]'
          : 'bg-[linear-gradient(180deg,rgba(28,18,12,0.72)_0%,rgba(12,9,7,0.3)_100%)] ring-1 ring-white/6 hover:ring-[color:var(--color-accent)]/30 shadow-[0_20px_50px_rgba(0,0,0,0.22)]',
      )}
    >
      {pkg.highlighted && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--color-surface)] px-3 py-1 text-xs font-bold text-[color:var(--text-link)] ring-1 ring-[color:var(--color-accent)]/40">
            <Star className="h-3 w-3 fill-current" /> Beliebt
          </span>
        </div>
      )}

      <div className="text-center">
        <h3 className="card-title">{pkg.name}</h3>
        <p className="mt-2 text-2xl font-bold leading-tight text-[color:var(--text-heading)]">{formatPrice(pkg.price)}</p>
        <p className="body-copy mt-2">{pkg.visibility}</p>
      </div>

      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-white/8 pt-5 text-sm leading-6">
        <dt className="font-semibold text-[color:var(--text-heading)]">Logo</dt>
        <dd className="text-[color:var(--text-copy)]">{pkg.logoSize}</dd>
        <dt className="font-semibold text-[color:var(--text-heading)]">Platzierung</dt>
        <dd className="text-[color:var(--text-copy)]">{pkg.placement}</dd>
      </dl>

      {/* Linksbündig: Bei zentrierten Zeilen standen die Haken jeder Zeile an einer anderen Stelle. */}
      <ul className="mb-6 mt-5 flex-1 space-y-2.5 border-t border-white/8 pt-5">
        {pkg.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-sm leading-6 text-[color:var(--text-copy)]">
            <Check className="mt-1 h-4 w-4 flex-shrink-0 text-[color:var(--color-accent)]" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Button href={`/sponsoren/checkout?package=${pkg.id}`} variant={pkg.highlighted ? 'primary' : 'secondary'} className="w-full">
        Paket wählen
      </Button>
    </div>
  );
}
