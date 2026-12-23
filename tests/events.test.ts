import test from 'node:test';
import assert from 'node:assert/strict';
import { formatEventDateRange, getEventDateLabel, getUpcomingEvents, HOMEPAGE_EVENTS_PREVIEW_LIMIT, sortEventsByDate } from '@/lib/events';
import { resolveEventCtaUrl } from '@/lib/site';
import type { Event } from '@/lib/types';

const REFERENCE_DATE = '2026-10-24';

function buildEvent(overrides: Partial<Event>): Event {
  return {
    id: overrides.id || `event-${Math.random().toString(36).slice(2, 10)}`,
    title: overrides.title || 'Testveranstaltung',
    date: overrides.date || 'Datum folgt',
    location: overrides.location || 'Testort',
    festivalName: overrides.festivalName || 'Testfestival',
    description: overrides.description || 'Beschreibung',
    status: overrides.status || 'confirmed',
    ctaText: overrides.ctaText || 'Mehr erfahren',
    ...overrides,
  };
}

test('Limit-Option begrenzt die gelieferten Veranstaltungen auf die naechsten Termine', () => {
  const events = [
    buildEvent({ id: 'e1', title: 'Eins', startDate: '2027-01-10' }),
    buildEvent({ id: 'e2', title: 'Zwei', startDate: '2026-11-05' }),
    buildEvent({ id: 'e3', title: 'Drei', startDate: '2026-12-01' }),
    buildEvent({ id: 'e4', title: 'Vier', startDate: '2027-03-15' }),
    buildEvent({ id: 'e5', title: 'Fuenf', startDate: '2026-10-30' }),
  ];

  const preview = getUpcomingEvents(events, { limit: HOMEPAGE_EVENTS_PREVIEW_LIMIT, referenceDate: REFERENCE_DATE });

  assert.equal(preview.length, 3);
  assert.deepEqual(
    preview.map((event) => event.id),
    ['e5', 'e2', 'e3']
  );
});

test('ohne Limit werden alle vorschaufaehigen Veranstaltungen geliefert', () => {
  const events = [
    buildEvent({ id: 'e1', startDate: '2027-01-10' }),
    buildEvent({ id: 'e2', startDate: '2026-11-05' }),
    buildEvent({ id: 'e3', startDate: '2026-12-01' }),
    buildEvent({ id: 'e4', startDate: '2027-03-15' }),
    buildEvent({ id: 'e5', startDate: '2026-10-30' }),
  ];

  const eligible = getUpcomingEvents(events, { referenceDate: REFERENCE_DATE });

  assert.equal(eligible.length, 5);
});

test('vergangene, abgesagte und undatierte Veranstaltungen sind nicht vorschaufaehig', () => {
  const events = [
    buildEvent({ id: 'zukuenftig', startDate: '2026-12-01' }),
    buildEvent({ id: 'vergangen', startDate: '2026-10-01', endDate: '2026-10-02' }),
    buildEvent({ id: 'abgesagt', startDate: '2026-12-01', status: 'cancelled' }),
    buildEvent({ id: 'ohne-datum' }),
    buildEvent({ id: 'ungueltiges-datum', startDate: '2026-13-40' }),
    buildEvent({ id: 'laeuft-noch', startDate: '2026-10-20', endDate: '2026-10-24' }),
  ];

  const eligible = getUpcomingEvents(events, { referenceDate: REFERENCE_DATE });

  assert.deepEqual(
    eligible.map((event) => event.id),
    ['laeuft-noch', 'zukuenftig']
  );
});

test('mehrtaegige Veranstaltung ohne Enddatum gilt am Starttag als kommend', () => {
  const events = [buildEvent({ id: 'heute', startDate: '2026-10-24' })];

  const eligible = getUpcomingEvents(events, { referenceDate: REFERENCE_DATE });

  assert.equal(eligible.length, 1);
});

test('Status-Filter liefert alle bestaetigten Veranstaltungen ohne Begrenzung und blendet andere Status aus', () => {
  const events = [
    buildEvent({ id: 'c2', startDate: '2026-11-02' }),
    buildEvent({ id: 'c1', startDate: '2026-11-01' }),
    buildEvent({ id: 'c3', startDate: '2026-11-03' }),
    buildEvent({ id: 'c4', startDate: '2026-11-04' }),
    buildEvent({ id: 'geplant', startDate: '2026-11-05', status: 'planned' }),
    buildEvent({ id: 'abgeschlossen', startDate: '2026-11-06', status: 'completed' }),
    buildEvent({ id: 'abgesagt', startDate: '2026-11-07', status: 'cancelled' }),
  ];

  const confirmed = getUpcomingEvents(events, { status: 'confirmed', referenceDate: REFERENCE_DATE });

  // Mehr als drei bestaetigte Termine werden vollstaendig und sortiert geliefert.
  assert.deepEqual(
    confirmed.map((event) => event.id),
    ['c1', 'c2', 'c3', 'c4']
  );
});

test('Datumsangabe wird einheitlich aus Start- und Enddatum gebildet', () => {
  assert.equal(formatEventDateRange('2027-07-11'), '11. Juli 2027');
  assert.equal(formatEventDateRange('2027-07-11', '2027-07-11'), '11. Juli 2027');
  assert.equal(formatEventDateRange('2027-03-10', '2027-03-14'), '10.–14. März 2027');
  assert.equal(formatEventDateRange('2027-06-30', '2027-07-02'), '30. Juni – 2. Juli 2027');
  assert.equal(formatEventDateRange('2026-12-30', '2027-01-02'), '30. Dezember 2026 – 2. Januar 2027');
  assert.equal(formatEventDateRange('2027-07-11', 'kaputt'), '11. Juli 2027');
  assert.equal(formatEventDateRange('2027-02-30'), '');
  assert.equal(formatEventDateRange(undefined), '');
});

test('Freitext-Datum dient nur noch als Rueckfall ohne strukturiertes Startdatum', () => {
  assert.equal(getEventDateLabel({ date: '10.-14.März 2027', startDate: '2027-03-10', endDate: '2027-03-14' }), '10.–14. März 2027');
  assert.equal(getEventDateLabel({ date: 'Sommer 2027' }), 'Sommer 2027');
  assert.equal(getEventDateLabel({ date: '' }), '');
});

test('Veranstaltungen werden nach Datum sortiert, undatierte stehen am Ende', () => {
  const events = [
    buildEvent({ id: 'wacken', title: 'Wacken', startDate: '2027-07-28', endDate: '2027-07-31' }),
    buildEvent({ id: 'ohne-datum', title: 'Ohne Datum', startDate: undefined }),
    buildEvent({ id: 'klosterbeben', title: 'Klosterbeben', startDate: '2027-06-11', endDate: '2027-06-12' }),
    buildEvent({ id: 'ihm', title: 'IHM', startDate: '2027-03-10', endDate: '2027-03-14' }),
    buildEvent({ id: 'rockharz', title: 'Rockharz', startDate: '2027-07-07', endDate: '2027-07-10' }),
  ];

  assert.deepEqual(sortEventsByDate(events).map((event) => event.id), ['ihm', 'klosterbeben', 'rockharz', 'wacken', 'ohne-datum']);
  assert.deepEqual(sortEventsByDate(events, 'descending').map((event) => event.id), ['wacken', 'rockharz', 'klosterbeben', 'ihm', 'ohne-datum']);
  assert.deepEqual(events.map((event) => event.id)[0], 'wacken', 'die Eingabe bleibt unveraendert');
});

test('E-Mail-Adresse als Button-Link wird zum mailto-Link', () => {
  assert.equal(resolveEventCtaUrl('info@headbang-handwerk.de'), 'mailto:info@headbang-handwerk.de');
  assert.equal(resolveEventCtaUrl('mailto:info@headbang-handwerk.de'), 'mailto:info@headbang-handwerk.de');
  assert.equal(resolveEventCtaUrl('https://www.wacken.com/de/'), 'https://www.wacken.com/de/');
  assert.equal(resolveEventCtaUrl('klosterbeben.de'), 'https://klosterbeben.de');
  assert.equal(resolveEventCtaUrl(''), '/kontakt');
});
