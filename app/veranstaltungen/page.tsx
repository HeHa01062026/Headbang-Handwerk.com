import type { Metadata } from 'next';
import { EditablePageShell } from '@/components/editable-page-shell';
import { EventCard } from '@/components/event-card';
import { LiveEditableText } from '@/components/live-editable-text';
import { isAdminAuthenticated } from '@/lib/cms/auth';
import { getUpcomingEvents, HOMEPAGE_EVENTS_PREVIEW_LIMIT, resolveEventDetailViewMode, sortEventsByDate } from '@/lib/events';
import { resolveLiveHtml } from '@/lib/cms/live-editor';
import { getCmsContent } from '@/lib/cms/storage';
import { getEventStandHref } from '@/lib/site';
import { serializeBannerSlots } from '@/lib/event-stand';
import { cn } from '@/lib/utils';
import type { Event } from '@/lib/types';
import { addEventAction, removeEventAction, toggleEventStatusAction, updateEventAction } from './actions';

export const metadata: Metadata = {
  title: 'Veranstaltungen – Headbang Handwerk',
  description: 'Alle Termine von Headbang Handwerk: Festivals und Messen, auf denen wir das Handwerk erlebbar machen.',
};

// Farbe je Abschnitt: Punkt mit Schein und zwei Linien links und rechts der Überschrift.
const SECTION_TONES: Record<Event['status'], { dot: string; line: string }> = {
  confirmed: { dot: 'bg-green-500 shadow-[0_0_14px_rgba(34,197,94,0.75)]', line: 'to-green-500/70' },
  planned: { dot: 'bg-yellow-500 shadow-[0_0_14px_rgba(234,179,8,0.75)]', line: 'to-yellow-500/70' },
  cancelled: { dot: 'bg-red-500 shadow-[0_0_14px_rgba(239,68,68,0.75)]', line: 'to-red-500/70' },
  completed: { dot: 'bg-slate-400 shadow-[0_0_14px_rgba(148,163,184,0.6)]', line: 'to-slate-400/70' },
};

// Startspalte für Karten einer unvollständigen letzten Reihe, damit sie mittig stehen statt links mit
// einem Loch rechts. Tablet: 2 Karten je Reihe (4 Spalten), Desktop: 3 Karten je Reihe (6 Spalten).
function getEventCardPlacement(index: number, total: number) {
  const isLast = index === total - 1;
  const aloneOnTablet = isLast && total % 2 === 1;

  return cn(
    'md:col-span-2',
    aloneOnTablet && 'md:col-start-2',
    total % 3 === 1 && isLast
      ? 'lg:col-start-3'
      : total % 3 === 2 && index === total - 2
        ? 'lg:col-start-2'
        : aloneOnTablet && 'lg:col-start-auto',
  );
}

export default async function VeranstaltungenPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string; adminSaved?: string; adminError?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const cms = await getCmsContent();
  const isAuthenticatedAdmin = await isAdminAuthenticated();
  const isAdmin = isAuthenticatedAdmin && params?.view !== 'user';
  const liveEditor = cms.site.liveEditor;
  const events = cms.site.events;
  // Kommende Termine: nächster zuerst. Abgeschlossene: neuester zuerst.
  const confirmed = sortEventsByDate(events.filter((e) => e.status === 'confirmed'));
  const planned = sortEventsByDate(events.filter((e) => e.status === 'planned'));
  const completed = sortEventsByDate(events.filter((e) => e.status === 'completed'), 'descending');
  const cancelled = sortEventsByDate(events.filter((e) => e.status === 'cancelled'));
  // Alle vorschaufaehigen Veranstaltungen ohne Begrenzung zaehlen. Die Begrenzung auf
  // HOMEPAGE_EVENTS_PREVIEW_LIMIT gilt ausschließlich für die Startseiten-Vorschau
  // und beschränkt niemals die vollständige Übersicht auf dieser Seite.
  const previewEligibleEvents = getUpcomingEvents(events);

  function getDetailViewModeLabel(event: (typeof events)[number]) {
    const mode = resolveEventDetailViewMode(event);

    if (mode === 'stand3d') {
      return '3D-Stand';
    }

    if (mode === 'sponsoring2d') {
      return 'Sponsoring 2D';
    }

    return 'Keine Zusatzansicht';
  }

  function getAdminErrorMessage(adminError?: string) {
    if (!adminError) {
      return null;
    }

    return adminError;
  }

  // Layout kommt vollständig aus dem Code: Die früher im Live-Editor gespeicherten Boxmaße
  // (events.intro.box, events.*Heading.box, events.card.*.box) werden nicht mehr gelesen. Sie hatten
  // Titel und Überschriften aus der Mitte geschoben und Karten abgeschnitten bzw. überlappen lassen.
  function renderSection(title: string, editorKey: string, status: Event['status'], items: Event[]) {
    if (!items.length) {
      return null;
    }

    const tone = SECTION_TONES[status];

    return (
      <section>
        <h2 className="section-title flex items-center justify-center gap-4 sm:gap-6">
          <span aria-hidden="true" className={cn('h-0.5 min-w-4 max-w-40 flex-1 rounded-full bg-linear-to-r from-transparent', tone.line)} />
          <span className="inline-flex items-center gap-3">
            <span aria-hidden="true" className={cn('h-3 w-3 shrink-0 rounded-full', tone.dot)} />
            <LiveEditableText as="span" className="inline" editorKey={editorKey} initialHtml={resolveLiveHtml(liveEditor, editorKey, title)} isAdmin={isAdmin} title={`${title} Überschrift`} />
          </span>
          <span aria-hidden="true" className={cn('h-0.5 min-w-4 max-w-40 flex-1 rounded-full bg-linear-to-l from-transparent', tone.line)} />
        </h2>
        {/* Die Karten übernehmen per Subgrid die Zeilen dieses Rasters (siehe EventCard). Kein
            Zeilenabstand (gap-y-0): Das Subgrid würde ihn auch zwischen die Zeilen innerhalb jeder Karte
            verteilen. Der Abstand zwischen den Kartenreihen kommt von mb-6 an der Karte, -mb-6 hebt ihn
            unter der letzten Reihe wieder auf. */}
        {/* Raster mit doppelter Spaltenzahl (4 bzw. 6), jede Karte belegt zwei Spalten: So lässt sich eine
            unvollständige letzte Reihe per Startspalte mittig setzen (siehe getEventCardPlacement). */}
        <div className="mt-8 -mb-6 grid grid-cols-1 gap-x-6 gap-y-0 md:grid-cols-4 lg:grid-cols-6">
          {items.map((event, index) => (
            <EventCard key={event.id} event={event} isAdmin={isAdmin} liveEditor={liveEditor} editorKeyPrefix={`events.cards.${event.id}`} className={getEventCardPlacement(index, items.length)} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <EditablePageShell cms={cms} isAdmin={isAdmin} mainClassName="min-h-screen bg-transparent pt-6 pb-14 lg:pt-8">
        <div className="page-column">
          {isAdmin ? (
            <section className="mb-10 rounded-[1.8rem] border border-[color:var(--color-border)]/70 bg-[linear-gradient(180deg,rgba(22,14,10,0.88)_0%,rgba(10,7,5,0.82)_100%)] p-6 shadow-[0_18px_40px_rgba(0,0,0,0.22)]">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[color:var(--color-accent-soft)]">Admin Verwaltung</p>
                  <h2 className="mt-2 text-2xl font-black text-white">Veranstaltungen hinzufügen, entfernen und umschalten</h2>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-[color:var(--color-muted)]">Änderungen werden direkt ins CMS gespeichert. Der Status-Schalter wechselt zwischen Geplant und Bestätigt.</p>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-[color:var(--color-muted)]">Das neue Feld detailViewMode ist jetzt führend. standEnabled bleibt nur als kompatibler Spiegel für den 3D-Fall erhalten.</p>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-[color:var(--color-muted)]">Nur Veranstaltungen mit gültigem strukturiertem Startdatum erscheinen automatisch in der Startseiten-Vorschau. Die vollständige Übersicht auf dieser Seite zeigt unabhängig davon immer alle gespeicherten Veranstaltungen.</p>
                </div>
                <div className="text-sm font-semibold">
                  {params?.adminSaved ? <p className="rounded-xl border border-green-500/30 bg-green-950/40 px-4 py-3 text-green-200">Änderung gespeichert.</p> : null}
                  {getAdminErrorMessage(params?.adminError) ? <p className="rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-red-200">{getAdminErrorMessage(params?.adminError)}</p> : null}
                </div>
              </div>

              <form action={addEventAction} encType="multipart/form-data" className="mt-6 grid gap-4 rounded-[1.4rem] border border-white/8 bg-black/15 p-5 lg:grid-cols-2">
                <input name="title" placeholder="Titel" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="festivalName" placeholder="Festivalname" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="location" placeholder="Ort" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-white">Startdatum</span>
                  <input name="startDate" type="date" required className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-white">Enddatum optional</span>
                  <input name="endDate" type="date" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                </label>
                <input name="ctaText" placeholder="Button Text" defaultValue="Mehr erfahren" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="ctaUrl" placeholder="Button Link" defaultValue="/kontakt" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="imageUrl" placeholder="Bild-URL optional" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="imageAlt" placeholder="Alternativtext für das Bild" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <label className="block lg:col-span-2">
                  <span className="mb-2 block text-sm font-semibold text-white">Veranstaltungsbild hochladen</span>
                  <input type="file" name="imageFile" accept=".png,.jpg,.jpeg,.webp" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none transition file:mr-4 file:rounded-lg file:border-0 file:bg-[color:var(--color-accent)] file:px-4 file:py-2 file:font-semibold file:text-white focus:border-[color:var(--color-accent)]" />
                  <span className="mt-2 block text-xs text-[color:var(--color-muted)]">Erlaubt sind PNG, JPG oder WEBP bis 3,5 MB. Ohne strukturiertes Startdatum erscheint die Veranstaltung spaeter nicht automatisch auf der Startseite.</span>
                </label>
                <input name="standAssetUrl" placeholder="3D-Stand Datei URL" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="standAssetName" placeholder="3D-Stand Dateiname" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <input name="standAssetContentType" placeholder="3D-Stand Content-Type, z.B. image/png" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-white">Detailansicht der Veranstaltung</span>
                  <select name="detailViewMode" defaultValue="none" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]">
                    <option value="none">Keine Zusatzansicht</option>
                    <option value="stand3d">3D-Stand</option>
                    <option value="sponsoring2d">Sponsoring 2D vorbereiten</option>
                  </select>
                </label>
                <select name="status" defaultValue="planned" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]">
                  <option value="planned">Geplant</option>
                  <option value="confirmed">Bestätigt</option>
                  <option value="completed">Abgeschlossen</option>
                  <option value="cancelled">Abgesagt</option>
                </select>
                <input name="id" placeholder="Optionale ID" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <textarea name="standLead" rows={3} placeholder="Optionaler Event-spezifischer Stand-Lead" className="lg:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <textarea name="description" rows={4} placeholder="Beschreibung" className="lg:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <textarea name="standBannerSlots" rows={6} placeholder="Banner-Slots, eine Zeile pro Slot: Name | Position | Größe | Preis | Sichtbarkeit | available/reserved/sold | Beschreibung" className="lg:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                <div className="lg:col-span-2 flex justify-end">
                  <button type="submit" className="rounded-xl bg-[color:var(--color-accent)] px-5 py-3 text-sm font-black text-black transition hover:brightness-110">Veranstaltung hinzufügen</button>
                </div>
              </form>

              {previewEligibleEvents.length ? (
                <div className="mt-5 rounded-[1.2rem] border border-emerald-500/20 bg-emerald-950/20 px-4 py-4 text-sm text-emerald-100">
                  Für die Startseiten-Vorschau qualifiziert sind aktuell {previewEligibleEvents.length} Veranstaltung{previewEligibleEvents.length === 1 ? '' : 'en'} mit gültigem strukturiertem Datum. Die Startseite zeigt davon automatisch nur die nächsten {HOMEPAGE_EVENTS_PREVIEW_LIMIT}. Diese Vorschau begrenzt ausschließlich die Startseite – die vollständige Übersicht auf /veranstaltungen zeigt weiterhin alle Veranstaltungen, auch Eintraege ohne gueltiges strukturiertes Datum.
                </div>
              ) : (
                <div className="mt-5 rounded-[1.2rem] border border-amber-500/20 bg-amber-950/20 px-4 py-4 text-sm text-amber-100">
                  Aktuell ist keine Veranstaltung für die automatische Startseiten-Vorschau qualifiziert. Das betrifft nur die Startseite: Die vollständige Übersicht auf /veranstaltungen zeigt weiterhin alle gespeicherten Veranstaltungen.
                </div>
              )}

              <div className="mt-6 grid gap-4 xl:grid-cols-2">
                {events.map((event) => (
                  <div key={event.id} className="rounded-[1.4rem] border border-white/8 bg-black/10 p-5">
                    <form action={updateEventAction} encType="multipart/form-data" className="grid gap-3 md:grid-cols-2">
                      <input type="hidden" name="id" value={event.id} />
                      {!event.startDate ? (
                        <div className="md:col-span-2 rounded-xl border border-amber-500/25 bg-amber-950/25 px-4 py-3 text-sm text-amber-100">
                          Hinweis zur Datumskorrektur: Dieser Eintrag hat noch kein gültiges Startdatum. Angezeigt wird bis dahin der alte Freitext „{event.date || '–'}“, und auf der Startseite erscheint er nicht. Bitte ein Startdatum eintragen und speichern.
                        </div>
                      ) : null}
                      <input name="title" defaultValue={event.title} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <input name="festivalName" defaultValue={event.festivalName} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <input name="location" defaultValue={event.location} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-white">Startdatum</span>
                        <input name="startDate" type="date" required defaultValue={event.startDate || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      </label>
                      <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-white">Enddatum optional</span>
                        <input name="endDate" type="date" defaultValue={event.endDate || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      </label>
                      <input name="ctaText" defaultValue={event.ctaText} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <input name="ctaUrl" defaultValue={event.ctaUrl || '/kontakt'} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <input name="imageUrl" defaultValue={event.imageUrl || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" placeholder="Bild-URL optional" />
                      <input name="imageAlt" defaultValue={event.imageAlt || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" placeholder="Alternativtext für das Bild" />
                      <label className="block md:col-span-2">
                        <span className="mb-2 block text-sm font-semibold text-white">Neues Veranstaltungsbild hochladen</span>
                        <input type="file" name="imageFile" accept=".png,.jpg,.jpeg,.webp" className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none transition file:mr-4 file:rounded-lg file:border-0 file:bg-[color:var(--color-accent)] file:px-4 file:py-2 file:font-semibold file:text-white focus:border-[color:var(--color-accent)]" />
                        <span className="mt-2 block text-xs text-[color:var(--color-muted)]">Upload ersetzt die Bild-URL. Erlaubt sind PNG, JPG oder WEBP bis 3,5 MB.</span>
                      </label>
                      <label className="inline-flex items-center gap-3 rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-3 text-sm text-[color:var(--color-muted)] md:col-span-2">
                        <input type="checkbox" name="removeImage" className="h-4 w-4 rounded border-[color:var(--color-border)] bg-black/20" />
                        Vorhandenes Veranstaltungsbild entfernen
                      </label>
                      {event.imageUrl ? (
                        <div className="md:col-span-2 rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-4 text-sm text-[color:var(--color-muted)]">
                          Aktuell ist bereits ein Veranstaltungsbild hinterlegt.
                        </div>
                      ) : null}
                      <input name="standAssetUrl" defaultValue={event.stand?.assetUrl || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <input name="standAssetName" defaultValue={event.stand?.assetName || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <input name="standAssetContentType" defaultValue={event.stand?.assetContentType || ''} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <label className="block">
                        <span className="mb-2 block text-sm font-semibold text-white">Detailansicht der Veranstaltung</span>
                        <select name="detailViewMode" defaultValue={resolveEventDetailViewMode(event)} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]">
                          <option value="none">Keine Zusatzansicht</option>
                          <option value="stand3d">3D-Stand</option>
                          <option value="sponsoring2d">Sponsoring 2D vorbereiten</option>
                        </select>
                      </label>
                      <select name="status" defaultValue={event.status} className="w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]">
                        <option value="planned">Geplant</option>
                        <option value="confirmed">Bestätigt</option>
                        <option value="completed">Abgeschlossen</option>
                        <option value="cancelled">Abgesagt</option>
                      </select>
                      {resolveEventDetailViewMode(event) === 'stand3d' ? (
                        <a href={getEventStandHref(event.id)} className="rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-3 text-sm text-[color:var(--color-muted)] transition hover:border-[color:var(--color-accent)] hover:text-white">Stand öffnen: {event.id}</a>
                      ) : resolveEventDetailViewMode(event) === 'sponsoring2d' ? (
                        <div className="rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-3 text-sm text-[color:var(--color-muted)]">Sponsoringansicht vorbereitet, öffentliche Route folgt in einem späteren Schritt</div>
                      ) : (
                        <div className="rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-3 text-sm text-[color:var(--color-muted)]">Aktuell ist keine zusätzliche Veranstaltungsansicht aktiv</div>
                      )}
                      <textarea name="description" rows={4} defaultValue={event.description} className="md:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <textarea name="standLead" rows={3} defaultValue={event.stand?.lead || ''} className="md:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <textarea name="standBannerSlots" rows={6} defaultValue={serializeBannerSlots(event.stand?.bannerSlots || [])} className="md:col-span-2 w-full rounded-xl border border-[color:var(--color-border)] bg-black/20 px-4 py-3 text-white outline-none focus:border-[color:var(--color-accent)]" />
                      <div className="md:col-span-2 flex flex-wrap gap-3">
                        <button type="submit" className="rounded-xl border border-[color:var(--color-accent)]/50 px-4 py-3 text-sm font-black text-[color:var(--color-accent-soft)] transition hover:border-[color:var(--color-accent)] hover:text-white">Speichern</button>
                        <a href={`/admin/veranstaltungen/${event.id}/sponsoring`} className="rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-3 text-sm font-black text-white transition hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent-soft)]">Sponsoring verwalten</a>
                      </div>
                    </form>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {event.status === 'planned' || event.status === 'confirmed' ? (
                        <form action={toggleEventStatusAction}>
                          <input type="hidden" name="id" value={event.id} />
                          <button type="submit" className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm font-black text-amber-200 transition hover:bg-amber-500/25">Auf {event.status === 'confirmed' ? 'Geplant' : 'Bestätigt'} umschalten</button>
                        </form>
                      ) : (
                        <div className="rounded-xl border border-[color:var(--color-border)]/70 bg-black/15 px-4 py-3 text-sm text-[color:var(--color-muted)]">Statuswechsel per Schnellschalter nur für geplant und bestätigt</div>
                      )}
                      <div className="rounded-xl border border-sky-500/20 bg-sky-950/20 px-4 py-3 text-sm text-sky-100">Aktive Detailansicht: {getDetailViewModeLabel(event)}</div>
                      <form action={removeEventAction}>
                        <input type="hidden" name="id" value={event.id} />
                        <button type="submit" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm font-black text-red-200 transition hover:bg-red-500/25">Entfernen</button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Abstände zwischen Einleitung und Abschnitten nur über gap (wie auf „Über uns“). */}
          <div className="page-stack">
            <div className="page-intro">
              <h1 className="page-title">
                <LiveEditableText as="span" className="inline" editorKey="events.titlePrefix" initialHtml={resolveLiveHtml(liveEditor, 'events.titlePrefix', 'Unsere')} isAdmin={isAdmin} title="Veranstaltungen Titel Anfang" />{' '}
                <LiveEditableText as="span" className="inline" editorKey="events.titleHighlight" initialHtml={resolveLiveHtml(liveEditor, 'events.titleHighlight', 'Termine')} isAdmin={isAdmin} title="Veranstaltungen Titel Highlight" />
              </h1>
              <LiveEditableText as="div" className="body-copy-lg" editorKey="events.lead" initialHtml={resolveLiveHtml(liveEditor, 'events.lead', 'Wir sind auf den größten Metal-Festivals Europas vertreten. Hier findet ihr alle aktuellen und geplanten Veranstaltungen.')} isAdmin={isAdmin} title="Veranstaltungen Einleitung" />
            </div>

            {renderSection('Bestätigt', 'events.confirmedHeading', 'confirmed', confirmed)}
            {renderSection('Geplant', 'events.plannedHeading', 'planned', planned)}
            {renderSection('Abgesagt', 'events.cancelledHeading', 'cancelled', cancelled)}
            {renderSection('Abgeschlossen', 'events.completedHeading', 'completed', completed)}
          </div>
        </div>
    </EditablePageShell>
  );
}
