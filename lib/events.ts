import type { Event } from '@/lib/types';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const BERLIN_TIME_ZONE = 'Europe/Berlin';

export const EVENT_IMAGE_MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;

const EVENT_IMAGE_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const EVENT_IMAGE_FILE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export type EventStatus = Event['status'];
export type EventDetailViewMode = NonNullable<Event['detailViewMode']>;

export function isEventStatus(value: string): value is EventStatus {
  return value === 'planned' || value === 'confirmed' || value === 'completed' || value === 'cancelled';
}

export function isEventDetailViewMode(value: string): value is EventDetailViewMode {
  return value === 'none' || value === 'stand3d' || value === 'sponsoring2d';
}

export function normalizeEventDetailViewMode(value: unknown, fallback: EventDetailViewMode = 'none'): EventDetailViewMode {
  const candidate = String(value ?? '').trim();
  return isEventDetailViewMode(candidate) ? candidate : fallback;
}

export function resolveEventDetailViewMode(event: Pick<Event, 'detailViewMode' | 'standEnabled'>): EventDetailViewMode {
  if (isEventDetailViewMode(String(event.detailViewMode ?? '').trim())) {
    return event.detailViewMode as EventDetailViewMode;
  }

  return event.standEnabled ? 'stand3d' : 'none';
}

export function normalizeEventStatus(value: unknown, fallback: EventStatus = 'planned'): EventStatus {
  const candidate = String(value ?? '').trim();
  return isEventStatus(candidate) ? candidate : fallback;
}

export function isValidIsoDateString(value: string) {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map((part) => Number.parseInt(part, 10));
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  return (
    Number.isFinite(year) &&
    Number.isFinite(month) &&
    Number.isFinite(day) &&
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function normalizeStructuredEventDate(value: unknown) {
  const candidate = String(value ?? '').trim();

  if (!candidate || !isValidIsoDateString(candidate)) {
    return undefined;
  }

  return candidate;
}

export function getBerlinTodayDateString(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BERLIN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('Berlin-Datum konnte nicht bestimmt werden.');
  }

  return `${year}-${month}-${day}`;
}

export function getEffectiveEventEndDate(event: Pick<Event, 'startDate' | 'endDate'>) {
  return event.endDate || event.startDate;
}

function compareEventIdentity(left: Event, right: Event) {
  const titleComparison = left.title.localeCompare(right.title, 'de');

  if (titleComparison !== 0) {
    return titleComparison;
  }

  return left.id.localeCompare(right.id, 'de');
}

export const HOMEPAGE_EVENTS_PREVIEW_LIMIT = 3;

export function getUpcomingEvents(
  events: Event[],
  options?: { limit?: number; referenceDate?: string; status?: EventStatus }
) {
  const referenceDate = normalizeStructuredEventDate(options?.referenceDate) || getBerlinTodayDateString();
  const requestedLimit = options?.limit;
  const limit = typeof requestedLimit === 'number' && Number.isFinite(requestedLimit) ? Math.max(1, Math.floor(requestedLimit)) : undefined;
  const requestedStatus = options?.status;

  const eligibleEvents = events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => {
      if (!event.startDate || !isValidIsoDateString(event.startDate)) {
        return false;
      }

      if (event.status === 'cancelled') {
        return false;
      }

      if (requestedStatus && event.status !== requestedStatus) {
        return false;
      }

      const effectiveEndDate = getEffectiveEventEndDate(event);

      if (!effectiveEndDate || !isValidIsoDateString(effectiveEndDate)) {
        return false;
      }

      return effectiveEndDate >= referenceDate;
    })
    .sort((left, right) => {
      if (left.event.startDate !== right.event.startDate) {
        return left.event.startDate!.localeCompare(right.event.startDate!);
      }

      const leftEndDate = getEffectiveEventEndDate(left.event) || left.event.startDate!;
      const rightEndDate = getEffectiveEventEndDate(right.event) || right.event.startDate!;

      if (leftEndDate !== rightEndDate) {
        return leftEndDate.localeCompare(rightEndDate);
      }

      const identityComparison = compareEventIdentity(left.event, right.event);

      if (identityComparison !== 0) {
        return identityComparison;
      }

      return left.index - right.index;
    })
    .map(({ event }) => event);

  return typeof limit === 'number' ? eligibleEvents.slice(0, limit) : eligibleEvents;
}

const GERMAN_MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function splitIsoDate(value: string) {
  const [year, month, day] = value.split('-').map((part) => Number.parseInt(part, 10));
  return { year, month, day };
}

/**
 * Einheitliche Datumsangabe aus Start- und Enddatum (JJJJ-MM-TT), ohne Zeitzonenrechnung:
 * „11. Juli 2027“, „10.–14. März 2027“, „30. Juni – 2. Juli 2027“, „30. Dezember 2026 – 2. Januar 2027“.
 * Ungültige Angaben liefern einen leeren Text.
 */
export function formatEventDateRange(startDate?: string, endDate?: string) {
  if (!startDate || !isValidIsoDateString(startDate)) {
    return '';
  }

  const start = splitIsoDate(startDate);
  const startMonth = GERMAN_MONTH_NAMES[start.month - 1];

  if (!endDate || !isValidIsoDateString(endDate) || endDate <= startDate) {
    return `${start.day}. ${startMonth} ${start.year}`;
  }

  const end = splitIsoDate(endDate);
  const endMonth = GERMAN_MONTH_NAMES[end.month - 1];

  if (start.year !== end.year) {
    return `${start.day}. ${startMonth} ${start.year} – ${end.day}. ${endMonth} ${end.year}`;
  }

  if (start.month !== end.month) {
    return `${start.day}. ${startMonth} – ${end.day}. ${endMonth} ${end.year}`;
  }

  return `${start.day}.–${end.day}. ${endMonth} ${end.year}`;
}

/**
 * Angezeigtes Datum einer Veranstaltung. Maßgeblich sind die strukturierten Felder startDate/endDate.
 * Das alte Freitextfeld `date` dient nur noch als Rückfall für Einträge ohne gültiges Startdatum.
 */
export function getEventDateLabel(event: Pick<Event, 'date' | 'startDate' | 'endDate'>) {
  return formatEventDateRange(event.startDate, event.endDate) || event.date || '';
}

/**
 * Sortiert Veranstaltungen nach Startdatum, bei gleichem Start nach Enddatum, dann nach Titel.
 * `ascending` für kommende Termine (nächster zuerst), `descending` für abgeschlossene (neuester
 * zuerst). Einträge ohne gültiges Startdatum stehen immer am Ende, in ihrer bisherigen Reihenfolge.
 */
export function sortEventsByDate(events: Event[], direction: 'ascending' | 'descending' = 'ascending') {
  const factor = direction === 'ascending' ? 1 : -1;

  return events
    .map((event, index) => ({ event, index, hasDate: Boolean(event.startDate && isValidIsoDateString(event.startDate)) }))
    .sort((left, right) => {
      if (left.hasDate !== right.hasDate) {
        return left.hasDate ? -1 : 1;
      }

      if (!left.hasDate) {
        return left.index - right.index;
      }

      const startComparison = left.event.startDate!.localeCompare(right.event.startDate!);

      if (startComparison !== 0) {
        return startComparison * factor;
      }

      const endComparison = (getEffectiveEventEndDate(left.event) || '').localeCompare(getEffectiveEventEndDate(right.event) || '');

      if (endComparison !== 0) {
        return endComparison * factor;
      }

      return compareEventIdentity(left.event, right.event) || left.index - right.index;
    })
    .map(({ event }) => event);
}

export function validateStructuredEventDates(startDate: string, endDate: string) {
  if (!startDate) {
    return 'Das Startdatum ist erforderlich.';
  }

  if (!isValidIsoDateString(startDate)) {
    return 'Das Startdatum muss ein gueltiges Datum im Format JJJJ-MM-TT sein.';
  }

  if (!endDate) {
    return null;
  }

  if (!isValidIsoDateString(endDate)) {
    return 'Das Enddatum muss leer bleiben oder ein gueltiges Datum im Format JJJJ-MM-TT sein.';
  }

  if (endDate < startDate) {
    return 'Das Enddatum darf nicht vor dem Startdatum liegen.';
  }

  return null;
}

export function validateOptionalStructuredEventDates(startDate: string, endDate: string) {
  if (!startDate) {
    return null;
  }

  return validateStructuredEventDates(startDate, endDate);
}

export function validateEventImageFile(file: File) {
  const lowerFileName = file.name.toLowerCase();
  const hasAllowedExtension = EVENT_IMAGE_FILE_EXTENSIONS.some((extension) => lowerFileName.endsWith(extension));
  const hasAllowedContentType = !file.type || EVENT_IMAGE_CONTENT_TYPES.has(file.type);

  if (!hasAllowedExtension || !hasAllowedContentType) {
    return 'Bitte nur PNG, JPG oder WEBP als Veranstaltungsbild hochladen.';
  }

  if (file.size > EVENT_IMAGE_MAX_UPLOAD_BYTES) {
    return 'Das Veranstaltungsbild ist zu gross. Erlaubt sind maximal 3,5 MB.';
  }

  return null;
}