'use client';

import { useState } from 'react';
import { X, MapPin, Ruler, Euro } from 'lucide-react';
import { BannerSlot } from '@/lib/types';
import { formatPrice } from '@/lib/utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';

interface BannerSlotCardProps {
  slot: BannerSlot;
}

const availabilityMap = {
  available: { label: 'Verfügbar', variant: 'success' as const },
  reserved: { label: 'Reserviert', variant: 'warning' as const },
  sold: { label: 'Vergeben', variant: 'danger' as const },
};

export function BannerSlotCard({ slot }: BannerSlotCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const { label, variant } = availabilityMap[slot.available];

  return (
    <>
      <button
        onClick={() => setModalOpen(true)}
        className="flex h-full w-full cursor-pointer flex-col rounded-[1.4rem] bg-[linear-gradient(180deg,rgba(28,18,12,0.72)_0%,rgba(12,9,7,0.3)_100%)] p-6 text-left ring-1 ring-white/6 transition-all duration-300 hover:-translate-y-1 hover:ring-[color:var(--color-accent)]/40"
      >
        {/* Badge über dem Titel: Nebeneinander schob der Badge lange Titel aus der Karte („Seitenbanner“ abgeschnitten). */}
        <Badge variant={variant} className="mb-3 self-start">{label}</Badge>
        <h3 className="card-title mb-3">{slot.name}</h3>
        <div className="mb-4 flex-1 space-y-2">
          <div className="body-copy flex items-center gap-2">
            <MapPin className="h-4 w-4 flex-shrink-0 text-[color:var(--color-accent)]" />
            {slot.position}
          </div>
          <div className="body-copy flex items-center gap-2">
            <Ruler className="h-4 w-4 flex-shrink-0 text-[color:var(--color-accent)]" />
            {slot.size}
          </div>
          <div className="body-copy flex items-center gap-2">
            <Euro className="h-4 w-4 flex-shrink-0 text-[color:var(--color-accent)]" />
            {formatPrice(slot.price)} pro Festival
          </div>
        </div>
        <div className="link-copy cms-box-label">
          Sichtbarkeit: {slot.visibilityLevel}
        </div>
      </button>

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-6">
              <div>
                <h2 className="card-title mb-1">{slot.name}</h2>
                <Badge variant={variant}>{label}</Badge>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="link-copy transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="body-copy mb-6">{slot.description}</p>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="rounded-lg bg-black/30 p-3">
                <div className="body-copy mb-1 text-xs">Position</div>
                <div className="body-copy font-medium">{slot.position}</div>
              </div>
              <div className="rounded-lg bg-black/30 p-3">
                <div className="body-copy mb-1 text-xs">Größe</div>
                <div className="body-copy font-medium">{slot.size}</div>
              </div>
              <div className="rounded-lg bg-black/30 p-3">
                <div className="body-copy mb-1 text-xs">Sichtbarkeit</div>
                <div className="body-copy font-medium">{slot.visibilityLevel}</div>
              </div>
              <div className="rounded-lg bg-black/30 p-3">
                <div className="body-copy mb-1 text-xs">Preis</div>
                <div className="body-copy font-bold">{formatPrice(slot.price)}</div>
              </div>
            </div>

            {slot.available === 'available' ? (
              <Button
                href={`/kontakt?interesse=banner&slot=${slot.id}`}
                className="w-full"
              >
                Jetzt buchen
              </Button>
            ) : (
              <Button href="/kontakt" variant="ghost" className="w-full">
                Auf Warteliste setzen
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
