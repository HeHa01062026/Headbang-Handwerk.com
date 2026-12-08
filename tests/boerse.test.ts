import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicProfile,
  canDeleteEntry,
  completedYears,
  displayName,
  experienceLabel,
  experienceYears,
  normalizePrivateProfile,
  validatePrivateProfile,
} from '@/lib/boerse/profile';
import type { BoersePrivateProfile } from '@/lib/boerse/types';

function buildProfile(overrides: Partial<BoersePrivateProfile> = {}): BoersePrivateProfile {
  return {
    firstName: 'Kim',
    lastName: 'Muster',
    birthdate: '1990-06-15',
    ...overrides,
  };
}

test('Alter zaehlt vollendete Jahre und springt erst am Geburtstag', () => {
  assert.equal(completedYears('1990-06-15', new Date(2026, 5, 14)), 35);
  assert.equal(completedYears('1990-06-15', new Date(2026, 5, 15)), 36);
  assert.equal(completedYears('1990-06-15', new Date(2026, 5, 16)), 36);
  assert.equal(completedYears('1990-01-01', new Date(2026, 11, 31)), 36);
});

test('Alter behandelt Schalttag und ungueltige Daten', () => {
  // 29. Februar: in Nicht-Schaltjahren erst ab dem 1. Maerz vollendet.
  assert.equal(completedYears('2000-02-29', new Date(2026, 1, 28)), 25);
  assert.equal(completedYears('2000-02-29', new Date(2026, 2, 1)), 26);
  assert.equal(completedYears('2020-02-30', new Date(2026, 0, 1)), null);
  assert.equal(completedYears('kein-datum', new Date(2026, 0, 1)), null);
  // Geburtsdatum in der Zukunft ergibt kein Alter.
  assert.equal(completedYears('2030-01-01', new Date(2026, 0, 1)), null);
});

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

test('Anzeigename wird aus Vor- und Nachname abgeleitet', () => {
  assert.equal(displayName('Kim', 'Muster'), 'Kim Muster');
  assert.equal(displayName('  Kim ', ' Muster '), 'Kim Muster');
});

test('oeffentliches Profil enthaelt nie das Geburtsdatum', () => {
  const full = buildPublicProfile(
    buildProfile({ profession: 'Elektrikerin', professionSince: '2015' }),
    new Date(2026, 5, 20)
  );
  assert.equal('birthdate' in full, false);
  assert.deepEqual(full, {
    firstName: 'Kim',
    lastName: 'Muster',
    age: 36,
    profession: 'Elektrikerin',
    professionSince: '2015',
  });
});

test('optionale Angaben entfallen im oeffentlichen Profil', () => {
  const minimal = buildPublicProfile(buildProfile(), new Date(2026, 5, 14));
  assert.deepEqual(minimal, { firstName: 'Kim', lastName: 'Muster', age: 35 });
  assert.equal('profession' in minimal, false);
  assert.equal('professionSince' in minimal, false);
});

test('Formularwerte werden getrimmt und leere optionale Felder entfernt', () => {
  const profile = normalizePrivateProfile({
    firstName: ' Kim ',
    lastName: ' Muster ',
    birthdate: '1990-06-15',
    profession: '  ',
    professionSince: '',
  });
  assert.deepEqual(profile, { firstName: 'Kim', lastName: 'Muster', birthdate: '1990-06-15' });
});

test('Kontoangaben werden validiert', () => {
  const today = new Date(2026, 5, 20);
  assert.equal(validatePrivateProfile(buildProfile(), today), null);
  assert.equal(
    validatePrivateProfile(buildProfile({ profession: 'Elektrikerin', professionSince: '2015' }), today),
    null
  );
  // Bestehende Privatkonten ohne neue Angaben muessen sie nachtragen.
  assert.match(validatePrivateProfile(buildProfile({ firstName: '', lastName: '' }), today) || '', /Vor- und Nachnamen/);
  assert.match(validatePrivateProfile(buildProfile({ birthdate: '' }), today) || '', /Geburtsdatum/);
  assert.match(validatePrivateProfile(buildProfile({ birthdate: '2030-01-01' }), today) || '', /Geburtsdatum/);
  assert.match(validatePrivateProfile(buildProfile({ birthdate: '1899-12-31' }), today) || '', /Geburtsdatum/);
  assert.match(validatePrivateProfile(buildProfile({ professionSince: '2030' }), today) || '', /Im Beruf seit/);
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
