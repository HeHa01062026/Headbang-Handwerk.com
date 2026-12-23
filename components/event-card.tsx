import { Calendar, MapPin } from 'lucide-react';
import { Event } from '@/lib/types';
import type { LiveEditorContent } from '@/lib/cms/schema';
import { resolveLiveHtml } from '@/lib/cms/live-editor';
import { getEventDateLabel } from '@/lib/events';
import { resolveEventCtaUrl, resolveEventDetailHref } from '@/lib/site';
import { LiveEditableText } from './live-editable-text';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

interface EventCardProps {
  event: Event;
  isAdmin?: boolean;
  liveEditor?: LiveEditorContent;
  editorKeyPrefix?: string;
  /** Platzierung im umgebenden Raster (Spaltenbreite, Startspalte). */
  className?: string;
}

const EVENT_IMAGE_FALLBACK_SRC = '/Headbang Stand Bild.png';

function toComparableText(html: string) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('de');
}

// Die Zeile „Festivalname“ wiederholt oft nur den Titel („IHM 2027“ unter „IHM 2027“, „Klosterbeben“
// unter „Klosterbeben 2027“). Dann – oder wenn sie leer ist – sehen Besucher sie nicht.
function repeatsTitle(festivalNameHtml: string, titleHtml: string) {
  const festivalName = toComparableText(festivalNameHtml);
  return !festivalName || toComparableText(titleHtml).includes(festivalName);
}

/**
 * Karte einer Veranstaltung. Muss direkt in einem CSS-Grid stehen: Die Karte übernimmt per Subgrid
 * dessen Zeilen (Bild, Titel, Festivalname, Datum/Ort, Beschreibung, Button). So stehen Datum/Ort und
 * Buttons kartenübergreifend auf gleicher Höhe, auch wenn ein Titel umbricht. Die Zahl der Zeilen muss
 * zu row-span-6 (Karte) und row-span-5 (Link um den Inhalt) passen – eine ausgeblendete Zeile bleibt
 * deshalb als leerer Platzhalter stehen.
 */
export function EventCard({ event, isAdmin = false, liveEditor, editorKeyPrefix, className }: EventCardProps) {
  const resolvedKeyPrefix = editorKeyPrefix || `events.cards.${event.id}`;
  const detailHref = resolveEventDetailHref(event);
  const ctaHref = resolveEventCtaUrl(event.ctaUrl, event.ctaText);
  // Nur Webseiten in neuem Tab öffnen, mailto:/tel: nicht (sonst bliebe ein leerer Tab zurück).
  const opensNewTab = /^https?:\/\//i.test(ctaHref);
  const imageSrc = event.imageUrl || EVENT_IMAGE_FALLBACK_SRC;
  const imageAlt = event.imageAlt || event.title;
  const titleHtml = resolveLiveHtml(liveEditor, `${resolvedKeyPrefix}.title`, event.title);
  const festivalNameHtml = resolveLiveHtml(liveEditor, `${resolvedKeyPrefix}.festivalName`, event.festivalName);
  // Admins sehen die Zeile immer, damit sie bearbeitbar bleibt.
  const showFestivalName = isAdmin || !repeatsTitle(festivalNameHtml, titleHtml);
  // Das Datum kommt aus den strukturierten Feldern (Admin-Formular), nicht aus dem Live-Editor.
  const dateLabel = getEventDateLabel(event);

  const rows = (
    <>
      {/* Bilder sind meist Logos in sehr unterschiedlichen Formaten: vollständig zeigen (object-contain)
          statt das Feld auszufüllen und dabei bis zur Hälfte abzuschneiden. */}
      <div className="flex h-48 items-center justify-center overflow-hidden rounded-[1.2rem] border border-white/10 bg-black/40 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.22)]">
        <img src={imageSrc} alt={imageAlt} className="h-full w-full object-contain" />
      </div>
      <LiveEditableText
        as="h3"
        className="card-title mt-5"
        editorKey={`${resolvedKeyPrefix}.title`}
        initialHtml={titleHtml}
        isAdmin={isAdmin}
        title={`Veranstaltungstitel ${event.title}`}
      />
      {showFestivalName ? (
        <LiveEditableText
          as="p"
          className="body-copy mt-2"
          editorKey={`${resolvedKeyPrefix}.festivalName`}
          initialHtml={festivalNameHtml}
          isAdmin={isAdmin}
          title={`Festivalname ${event.title}`}
        />
      ) : (
        <div aria-hidden="true" />
      )}
      <div className="mx-auto mt-4 max-w-xs space-y-2">
        {dateLabel ? (
          <p className="body-copy flex items-center justify-center gap-2">
            <Calendar className="h-4 w-4 flex-shrink-0 text-[color:var(--color-accent)]" />
            <span>{dateLabel}</span>
          </p>
        ) : null}
        <div className="body-copy flex items-center justify-center gap-2">
          <MapPin className="h-4 w-4 flex-shrink-0 text-[color:var(--color-accent)]" />
          <LiveEditableText
            as="span"
            className="inline"
            editorKey={`${resolvedKeyPrefix}.location`}
            initialHtml={resolveLiveHtml(liveEditor, `${resolvedKeyPrefix}.location`, event.location)}
            isAdmin={isAdmin}
            title={`Veranstaltungsort ${event.title}`}
          />
        </div>
      </div>
      <LiveEditableText
        as="div"
        className="body-copy mx-auto mt-4 max-w-sm"
        editorKey={`${resolvedKeyPrefix}.description`}
        initialHtml={resolveLiveHtml(liveEditor, `${resolvedKeyPrefix}.description`, event.description)}
        isAdmin={isAdmin}
        title={`Veranstaltungsbeschreibung ${event.title}`}
      />
    </>
  );

  return (
    <article className={cn('row-span-6 mb-6 grid grid-cols-1 grid-rows-subgrid gap-y-0 rounded-[1.8rem] bg-[linear-gradient(180deg,rgba(28,18,12,0.72)_0%,rgba(12,9,7,0.3)_100%)] p-6 text-center ring-1 ring-white/6 shadow-[0_20px_50px_rgba(0,0,0,0.22)] transition-all duration-300 hover:-translate-y-1 hover:ring-[color:var(--color-accent)]/30 sm:p-8', className)}>
      {isAdmin || !detailHref ? (
        rows
      ) : (
        <a href={detailHref} className="row-span-5 grid grid-cols-1 grid-rows-subgrid gap-y-0 rounded-[1.2rem] transition focus:outline-none focus:ring-2 focus:ring-[color:var(--color-accent)] focus:ring-offset-2 focus:ring-offset-black">
          {rows}
        </a>
      )}
      <div className="mt-6 self-end">
        <Button href={ctaHref} target={opensNewTab ? '_blank' : undefined} rel={opensNewTab ? 'noreferrer noopener' : undefined} size="sm" variant="secondary" className="w-full">
          <LiveEditableText
            as="span"
            className="inline"
            editorKey={`${resolvedKeyPrefix}.ctaText`}
            initialHtml={resolveLiveHtml(liveEditor, `${resolvedKeyPrefix}.ctaText`, event.ctaText)}
            isAdmin={isAdmin}
            title={`Veranstaltungsbutton ${event.title}`}
          />
        </Button>
      </div>
    </article>
  );
}
