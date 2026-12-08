// Konto- und Profilhilfen der Festivalbörse: reine Funktionen ohne Firebase,
// damit Anzeigename, Altersberechnung, Berufserfahrung und das abgeleitete
// öffentliche Profil (ohne Geburtsdatum) testbar bleiben.
import type { BoerseEntry, BoersePrivateProfile, BoersePublicProfile } from './types';

/** Anzeigename einer Privatperson, abgeleitet aus Vor- und Nachname. */
export const displayName = (firstName: string, lastName: string) =>
  (firstName.trim() + ' ' + lastName.trim()).trim();

const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Prüft ein ISO-Datum (JJJJ-MM-TT) auf einen real existierenden Kalendertag. */
export function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = datePattern.exec(value || '');
  if (!match) return null;
  const year = Number(match[1]),
    month = Number(match[2]),
    day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

/**
 * Alter in vollendeten Jahren zum Stichtag. Berücksichtigt Monat und Tag des
 * Geburtsdatums, damit das Alter erst nach dem tatsächlichen Geburtstag steigt.
 */
export function completedYears(birthdate: string, today: Date = new Date()): number | null {
  const parts = parseIsoDate(birthdate);
  if (!parts) return null;
  let age = today.getFullYear() - parts.year;
  if (today.getMonth() + 1 < parts.month || (today.getMonth() + 1 === parts.month && today.getDate() < parts.day)) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

/** Berufserfahrung in Jahren aus dem Berufseinstiegsjahr (nur Jahresgenauigkeit). */
export function experienceYears(professionSince: string | undefined, today: Date = new Date()): number | null {
  if (!professionSince || !/^\d{4}$/.test(professionSince)) return null;
  const since = Number(professionSince);
  if (since < 1900) return null;
  const years = today.getFullYear() - since;
  return years >= 0 && years <= 100 ? years : null;
}

/** Da nur ein Jahr erfasst wird, ist die Angabe bewusst als „ca.“ formuliert. */
export const experienceLabel = (years: number) =>
  years < 1 ? 'unter einem Jahr' : years === 1 ? 'ca. 1 Jahr' : 'ca. ' + years + ' Jahre';

/** Übernimmt Formularwerte in ein getrimmtes Kontoprofil; leere optionale Felder entfallen. */
export function normalizePrivateProfile(input: Record<string, string | undefined>): BoersePrivateProfile {
  const clean = (value?: string) => (value || '').trim();
  const profile: BoersePrivateProfile = {
    firstName: clean(input.firstName),
    lastName: clean(input.lastName),
    birthdate: clean(input.birthdate),
  };
  if (clean(input.profession)) profile.profession = clean(input.profession);
  if (clean(input.professionSince)) profile.professionSince = clean(input.professionSince);
  return profile;
}

/** Prüft die Kontoangaben einer Privatperson; liefert eine Fehlermeldung oder null. */
export function validatePrivateProfile(profile: BoersePrivateProfile, today: Date = new Date()): string | null {
  if (!profile.firstName || profile.firstName.length > 60 || !profile.lastName || profile.lastName.length > 60) {
    return 'Bitte gib Vor- und Nachnamen mit je 1 bis 60 Zeichen an.';
  }
  if (profile.birthdate < '1900-01-01' || completedYears(profile.birthdate, today) == null) {
    return 'Bitte gib ein gültiges Geburtsdatum in der Vergangenheit an.';
  }
  if (profile.profession && profile.profession.length > 140) {
    return 'Der erlernte Beruf darf höchstens 140 Zeichen haben.';
  }
  if (profile.professionSince && experienceYears(profile.professionSince, today) == null) {
    return 'Bitte wähle für „Im Beruf seit“ ein Jahr zwischen 1900 und ' + today.getFullYear() + '.';
  }
  return null;
}

/**
 * Baut die abgeleiteten Angaben für boerseProfiles. Das Geburtsdatum wird
 * ausschließlich in das Alter übersetzt und nie mit ausgeliefert.
 */
export function buildPublicProfile(profile: BoersePrivateProfile, today: Date = new Date()): BoersePublicProfile {
  const result: BoersePublicProfile = { firstName: profile.firstName, lastName: profile.lastName };
  const age = completedYears(profile.birthdate, today);
  if (age != null) result.age = age;
  if (profile.profession) result.profession = profile.profession;
  if (profile.professionSince) result.professionSince = profile.professionSince;
  return result;
}

/** Löschen ist nur für den gespeicherten Ersteller erlaubt (Beispieleinträge nie). */
export function canDeleteEntry(
  accountId: string | null | undefined,
  entry: Pick<BoerseEntry, 'owner' | 'demo'>
): boolean {
  return Boolean(accountId) && entry.owner === accountId && !entry.demo;
}
