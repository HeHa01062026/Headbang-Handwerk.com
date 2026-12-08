import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composePayText,
  payFieldLabel,
  validateJobPublication,
} from '@/lib/boerse/jobs';
import {
  canDeleteEntry,
  displayName,
  entryDisplayName,
  experienceLabel,
  experienceYears,
  normalizePrivateProfile,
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
    type: overrides.type ?? 'Festanstellung',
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

test('vollstaendige Stellenanzeige darf veroeffentlicht werden', () => {
  assert.equal(validateJobPublication(buildJob()), null);
  assert.equal(
    validateJobPublication(buildJob({ extra: { VergütungBis: '3800', Arbeitszeitmodell: 'Vollzeit oder Teilzeit' } })),
    null
  );
});

test('Pflichtfelder werden beim Veroeffentlichen geprueft', () => {
  assert.match(validateJobPublication(buildJob({ type: 'Projektbezogene Anstellung' })) || '', /Beschäftigungsart/);
  assert.match(validateJobPublication(buildJob({ extra: { Beginn: '' } })) || '', /Beginn/);
  assert.match(validateJobPublication(buildJob({ extra: { Arbeitszeitmodell: '' } })) || '', /Arbeitszeitmodell/);
  assert.match(validateJobPublication(buildJob({ extra: { Bewerbungsweg: '' } })) || '', /Bewerbungsweg/);
  assert.match(validateJobPublication(buildJob({ extra: { VergütungVon: '' } })) || '', /Bruttovergütung/);
  assert.match(validateJobPublication(buildJob({ extra: { VergütungEinheit: 'Netto' } })) || '', /Bruttovergütung/);
});

test('Unverguetet nur bei Praktika mit Ausnahme', () => {
  const unpaid = {
    type: 'Pflichtpraktikum',
    extra: {
      Beginn: '2026-03-01',
      Arbeitszeitmodell: 'Teilzeit',
      VergütungAusnahme: 'Pflichtpraktikum laut Studienordnung',
      Bewerbungsweg: 'Über das Börsenpostfach',
    },
  };
  assert.equal(validateJobPublication(unpaid), null);
  assert.match(
    validateJobPublication({ ...unpaid, type: 'Festanstellung' }) || '',
    /nur bei Pflichtpraktika/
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
