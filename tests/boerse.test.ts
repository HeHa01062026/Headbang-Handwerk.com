import test from 'node:test';
import assert from 'node:assert/strict';
import { isFreshLogin } from '@/lib/boerse/delete-account';
import { isThreadUnread, unreadThreadIds } from '@/lib/boerse/messages';
import type { BoerseThread } from '@/lib/boerse/types';
import {
  composePayText,
  employmentTypeMatchesFilter,
  internshipKindFromLegacyType,
  normalizeEmploymentType,
  payFieldLabel,
  qualificationMatchesFilter,
  validateJobPublication,
} from '@/lib/boerse/jobs';
import {
  accountFromSnapshots,
  buildOrgDisplayName,
  canDeleteEntry,
  displayName,
  entryDisplayName,
  experienceLabel,
  experienceYears,
  normalizePrivateProfile,
  validateImageFile,
  validateOrgProfile,
  validatePrivateProfile,
} from '@/lib/boerse/profile';

test('Berufserfahrung wird aus dem Einstiegsjahr abgeleitet', () => {
  assert.equal(experienceYears('2020', new Date(2026, 0, 1)), 6);
  assert.equal(experienceYears('2026', new Date(2026, 0, 1)), 0);
  assert.equal(experienceYears('2030', new Date(2026, 0, 1)), null);
  assert.equal(experienceYears('abcd', new Date(2026, 0, 1)), null);
  assert.equal(experienceYears(undefined, new Date(2026, 0, 1)), null);
  assert.equal(experienceLabel(0), 'unter einem Jahr');
  assert.equal(experienceLabel(1), 'ca. 1 Jahr');
  assert.equal(experienceLabel(6), 'ca. 6 Jahre');
});

test('Kontoprofil ohne Geburtsdatum: Anzeigename Pflicht, Namen optional', () => {
  const profile = normalizePrivateProfile({
    name: ' Festival-Kim ',
    firstName: ' Kim ',
    lastName: ' Muster ',
    profession: '  ',
    professionSince: '',
  });
  assert.deepEqual(profile, { name: 'Festival-Kim', firstName: 'Kim', lastName: 'Muster' });
  // Es gibt keinerlei Geburtsdatums- oder Altersfeld im Kontoprofil.
  assert.equal('birthdate' in profile, false);
  assert.equal(validatePrivateProfile(profile), null);
  assert.equal(validatePrivateProfile({ name: 'Nur Anzeigename' }), null);
  assert.match(validatePrivateProfile({ name: '' }) || '', /Anzeigename/);
  assert.match(validatePrivateProfile({ name: 'Kim', firstName: 'Kim' }) || '', /gemeinsam/);
  assert.match(validatePrivateProfile({ name: 'Kim', professionSince: '2099' }) || '', /Im Beruf seit/);
});

test('freigegebener Eintrag zeigt standardmäßig den Anzeigenamen', () => {
  const account = { name: 'Festival-Kim', firstName: 'Kim', lastName: 'Muster' };
  assert.equal(entryDisplayName(account, false), 'Festival-Kim');
  // Vollständiger Name nur nach ausdrücklicher Freigabe …
  assert.equal(entryDisplayName(account, true), 'Kim Muster');
  // … und nur, wenn beide Namen im Konto hinterlegt sind.
  assert.equal(entryDisplayName({ name: 'Festival-Kim' }, true), 'Festival-Kim');
  assert.equal(displayName(' Kim ', ' Muster '), 'Kim Muster');
});

test('Loeschen ist nur fuer den gespeicherten Ersteller erlaubt', () => {
  const entry = { owner: 'uid-ersteller' };
  assert.equal(canDeleteEntry('uid-ersteller', entry), true);
  // Zweites Konto darf fremde Eintraege nicht loeschen (serverseitig durch
  // die Firestore-Regel "resource.data.owner == request.auth.uid" erzwungen).
  assert.equal(canDeleteEntry('uid-zweitkonto', entry), false);
  assert.equal(canDeleteEntry(null, entry), false);
  assert.equal(canDeleteEntry('uid-ersteller', { owner: 'uid-ersteller', demo: true }), false);
});

function buildJob(overrides: { type?: string; extra?: Record<string, string> } = {}) {
  return {
    type: overrides.type ?? 'Festanstellung (unbefristet)',
    extra: {
      Beginn: '2026-03-01',
      Arbeitszeitmodell: 'Vollzeit',
      VergütungVon: '3200',
      VergütungEinheit: '€ pro Monat',
      Bewerbungsweg: 'Über das Börsenpostfach',
      ...overrides.extra,
    },
  };
}

test('aeltere Beschaeftigungsarten werden auf die aktuellen abgebildet', () => {
  assert.equal(normalizeEmploymentType('Festanstellung'), 'Festanstellung (unbefristet)');
  assert.equal(normalizeEmploymentType('Pflichtpraktikum'), 'Praktikum');
  assert.equal(normalizeEmploymentType('Freiwilliges Praktikum'), 'Praktikum');
  // Nicht eindeutige Altwerte bleiben unveraendert (Neuauswahl beim Veroeffentlichen).
  assert.equal(normalizeEmploymentType('Projektbezogene Anstellung'), 'Projektbezogene Anstellung');
  assert.equal(internshipKindFromLegacyType('Pflichtpraktikum'), 'Pflichtpraktikum');
  assert.equal(internshipKindFromLegacyType('Festanstellung'), '');
  // Filter: Eintraege mit Altwerten zaehlen zur passenden neuen Art.
  assert.equal(employmentTypeMatchesFilter('Festanstellung', 'Festanstellung (unbefristet)'), true);
  assert.equal(employmentTypeMatchesFilter('Pflichtpraktikum', 'Praktikum'), true);
  assert.equal(employmentTypeMatchesFilter('Ausbildung', 'Praktikum'), false);
  assert.equal(employmentTypeMatchesFilter('Ausbildung', ''), true);
});

test('vollstaendige Stellenanzeige darf veroeffentlicht werden', () => {
  assert.equal(validateJobPublication(buildJob()), null);
  assert.equal(
    validateJobPublication(buildJob({ extra: { VergütungBis: '3800', Arbeitszeitmodell: 'Vollzeit oder Teilzeit' } })),
    null
  );
  assert.equal(
    validateJobPublication(buildJob({ type: 'Praktikum', extra: { Praktikumsart: 'Freiwilliges Praktikum' } })),
    null
  );
});

test('Pflichtfelder werden beim Veroeffentlichen geprueft', () => {
  assert.match(validateJobPublication(buildJob({ type: 'Projektbezogene Anstellung' })) || '', /Beschäftigungsart/);
  assert.match(validateJobPublication(buildJob({ type: 'Praktikum' })) || '', /Praktikumsart/);
  assert.match(validateJobPublication(buildJob({ extra: { Beginn: '' } })) || '', /Beginn/);
  assert.match(validateJobPublication(buildJob({ extra: { Arbeitszeitmodell: '' } })) || '', /Arbeitszeitmodell/);
  assert.match(validateJobPublication(buildJob({ extra: { Bewerbungsweg: '' } })) || '', /Bewerbungsweg/);
  assert.match(validateJobPublication(buildJob({ extra: { VergütungVon: '' } })) || '', /Bruttovergütung/);
  assert.match(validateJobPublication(buildJob({ extra: { VergütungEinheit: 'Netto' } })) || '', /Bruttovergütung/);
});

test('Unverguetet nur bei Praktika mit Ausnahme', () => {
  const unpaid = {
    type: 'Praktikum',
    extra: {
      Praktikumsart: 'Pflichtpraktikum',
      Beginn: '2026-03-01',
      Arbeitszeitmodell: 'Teilzeit',
      VergütungAusnahme: 'Pflichtpraktikum laut Studienordnung',
      Bewerbungsweg: 'Über das Börsenpostfach',
    },
  };
  assert.equal(validateJobPublication(unpaid), null);
  assert.match(
    validateJobPublication({ ...unpaid, type: 'Festanstellung (unbefristet)' }) || '',
    /nur bei Praktika/
  );
  assert.match(
    validateJobPublication({ ...unpaid, extra: { ...unpaid.extra, VergütungVon: '500' } }) || '',
    /entweder eine Vergütung/
  );
});

test('Verguetungszeile wird aus Betrag, Spanne oder Ausnahme gebildet', () => {
  assert.equal(composePayText({ VergütungVon: '3200', VergütungEinheit: '€ pro Monat' }), '3200 € pro Monat');
  assert.equal(
    composePayText({ VergütungVon: '16', VergütungBis: '19', VergütungEinheit: '€ pro Stunde' }),
    '16 bis 19 € pro Stunde'
  );
  assert.equal(composePayText({ VergütungAusnahme: 'Pflichtpraktikum' }), 'Unvergütet (Pflichtpraktikum)');
  assert.equal(composePayText({}), null);
  assert.equal(payFieldLabel('Ausbildung'), 'Ausbildungsvergütung');
  assert.equal(payFieldLabel('Festanstellung'), 'Vergütung (brutto)');
});

test('Rechtsform wird nur ergaenzt, wenn sie nicht im Namen steht', () => {
  assert.equal(buildOrgDisplayName('Bühnenbau Nord', 'GmbH'), 'Bühnenbau Nord GmbH');
  assert.equal(buildOrgDisplayName('Bühnenbau Nord GmbH', 'GmbH'), 'Bühnenbau Nord GmbH');
  assert.equal(buildOrgDisplayName('bühnenbau nord gmbh', 'GmbH'), 'bühnenbau nord gmbh');
  assert.equal(buildOrgDisplayName('Festival e. V.', 'e. V.'), 'Festival e. V.');
  assert.equal(buildOrgDisplayName('Bühnenbau Nord', ''), 'Bühnenbau Nord');
  assert.equal(buildOrgDisplayName('Kollektiv Süd', 'Eingetragene Genossenschaft'), 'Kollektiv Süd Eingetragene Genossenschaft');
});

test('Organisationsprofil wird validiert', () => {
  assert.equal(validateOrgProfile({ orgName: 'Bühnenbau Nord', legalForm: 'GmbH' }), null);
  assert.equal(validateOrgProfile({ orgName: 'Bühnenbau Nord' }), null);
  assert.match(validateOrgProfile({ orgName: '' }) || '', /Name der Organisation/);
  assert.match(validateOrgProfile({ orgName: 'x'.repeat(101) }) || '', /Name der Organisation/);
  assert.match(validateOrgProfile({ orgName: 'Ok', legalForm: 'x'.repeat(61) }) || '', /Rechtsform/);
});

test('Bild-Uploads erlauben nur JPG, PNG und WebP bis 2 MB', () => {
  assert.equal(validateImageFile({ type: 'image/png', size: 1024 }), null);
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 2 * 1024 * 1024 }), null);
  assert.equal(validateImageFile({ type: 'image/webp', size: 500 }), null);
  assert.match(validateImageFile({ type: 'image/gif', size: 1024 }) || '', /JPG, PNG oder WebP/);
  assert.match(validateImageFile({ type: 'application/pdf', size: 1024 }) || '', /JPG, PNG oder WebP/);
  assert.match(validateImageFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 }) || '', /2 MB/);
});

test('Kontoloeschung verlangt eine frische Anmeldung', () => {
  const now = 1_800_000_000;
  assert.equal(isFreshLogin(now - 60, now), true);
  assert.equal(isFreshLogin(now - 5 * 60, now), true);
  assert.equal(isFreshLogin(now - 5 * 60 - 1, now), false);
  assert.equal(isFreshLogin(now + 60, now), false);
  assert.equal(isFreshLogin(undefined, now), false);
  assert.equal(isFreshLogin('123', now), false);
});

// Regression zu „Mein Konto“: Ein bestätigtes Unternehmenskonto mit eigenem
// boerseUsers-Dokument bleibt gültig, auch wenn die getrennte Zusatzabfrage
// des Adminstatus (boerseAdmins) fehlschlägt und deshalb undefined liefert.
test('Unternehmenskonto gilt auch ohne lesbaren Adminstatus', () => {
  const profile = { name: 'Bühnenbau Muster GmbH', role: 'Unternehmen', orgName: 'Bühnenbau Muster', legalForm: 'GmbH' };
  const account = accountFromSnapshots('uid-1', profile, undefined);
  assert.deepEqual(account, {
    id: 'uid-1',
    name: 'Bühnenbau Muster GmbH',
    role: 'Unternehmen',
    firstName: undefined,
    lastName: undefined,
    profession: undefined,
    professionSince: undefined,
    orgName: 'Bühnenbau Muster',
    legalForm: 'GmbH',
  });
  // Nur ein fehlendes Profil führt zur Profilanlage („Konto vervollständigen“).
  assert.equal(accountFromSnapshots('uid-1', undefined, undefined), null);
  // Ein aktivierter Adminstatus hat weiterhin Vorrang.
  assert.equal(accountFromSnapshots('uid-1', profile, { enabled: true })?.role, 'Vereinsadmin');
  assert.equal(accountFromSnapshots('uid-1', profile, { enabled: false })?.role, 'Unternehmen');
});


// Gesuchte Qualifikation: freiwillige Angabe, unter „Festivaljobs“ filterbar.
// Anzeigen ohne diese Angabe bleiben gültig und erscheinen ohne Filter.
test('Qualifikationsfilter trifft nur passende Anzeigen', () => {
  const fachkraft = { 'Gesuchte Qualifikation': 'Fachkraft' };
  const quereinstieg = { 'Gesuchte Qualifikation': 'Quereinstieg möglich' };
  const ohne: Record<string, string> = {};
  assert.equal(qualificationMatchesFilter(fachkraft, 'Fachkraft'), true);
  assert.equal(qualificationMatchesFilter(quereinstieg, 'Fachkraft'), false);
  assert.equal(qualificationMatchesFilter(ohne, 'Fachkraft'), false);
  // Ohne Filter zählen alle Anzeigen – auch bestehende ohne die Angabe.
  assert.equal(qualificationMatchesFilter(ohne, ''), true);
  assert.equal(qualificationMatchesFilter(fachkraft, ''), true);
});

// Ungelesen-Status des Postfachs: Glocke nur bei eingehenden Nachrichten, die
// neuer sind als die eigene Lesebestätigung (readAt). Eigene gesendete
// Nachrichten lösen die Glocke nicht aus.
test('Ungelesen-Status reagiert nur auf eingehende neue Nachrichten', () => {
  const base: BoerseThread = {
    id: 't1', entryId: 'e1', title: 'Bühnenbau', from: 'alice', fromName: 'Alice',
    to: 'bob', participants: ['alice', 'bob'], action: 'Angebot', text: 'Hallo',
    price: '', createdAt: { seconds: 100 }, replies: [],
  };
  // Erstnachricht: ungelesen für den Empfänger, nicht für den Absender.
  assert.equal(isThreadUnread(base, 'bob'), true);
  assert.equal(isThreadUnread(base, 'alice'), false);
  // Lesebestätigung des Empfängers entfernt den Status.
  assert.equal(isThreadUnread({ ...base, readAt: { bob: { seconds: 150 } } }, 'bob'), false);
  // Antwort des Empfängers: jetzt ist der ursprüngliche Absender dran.
  const replied = { ...base, lastFrom: 'bob', lastMessageAt: { seconds: 200 }, readAt: { bob: { seconds: 150 } } };
  assert.equal(isThreadUnread(replied, 'alice'), true);
  assert.equal(isThreadUnread(replied, 'bob'), false);
  // Ältere Lesebestätigung deckt die neue Antwort nicht ab.
  assert.equal(isThreadUnread({ ...replied, readAt: { alice: { seconds: 120 }, bob: { seconds: 150 } } }, 'alice'), true);
  assert.equal(isThreadUnread({ ...replied, readAt: { alice: { seconds: 250 }, bob: { seconds: 150 } } }, 'alice'), false);
  // Schwebender Serverzeitstempel (null) zählt noch nicht als ungelesen.
  assert.equal(isThreadUnread({ ...base, createdAt: null }, 'bob'), false);
});

test('unreadThreadIds liefert die Ids ungelesener Unterhaltungen', () => {
  const t = (id: string, from: string, readAt?: BoerseThread['readAt']): BoerseThread => ({
    id, entryId: 'e', title: 'T', from, fromName: 'N', to: from === 'alice' ? 'bob' : 'alice',
    participants: ['alice', 'bob'], action: 'Anfrage', text: 'x', price: '',
    createdAt: { seconds: 100 }, replies: [], ...(readAt ? { readAt } : {}),
  });
  assert.deepEqual(
    unreadThreadIds([t('a', 'alice'), t('b', 'bob'), t('c', 'alice', { bob: { seconds: 200 } })], 'bob'),
    ['a']
  );
  assert.deepEqual(unreadThreadIds([t('a', 'alice')], ''), []);
});
