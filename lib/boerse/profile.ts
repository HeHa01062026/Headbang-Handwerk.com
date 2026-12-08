// Konto- und Profilhilfen der Festivalbörse: reine Funktionen ohne Firebase.
// Geburtsdatum und Alter sind bewusst kein Bestandteil von Konten, Profilen,
// Stellengesuchen oder Filtern. Vor- und Nachname bleiben privat im Konto und
// erscheinen nur nach ausdrücklicher Freigabe je Eintrag.
import type { BoerseEntry, BoersePrivateProfile } from './types';

/** Vollständiger Name aus Vor- und Nachname (nur nach ausdrücklicher Freigabe). */
export const displayName = (firstName: string, lastName: string) =>
  (firstName.trim() + ' ' + lastName.trim()).trim();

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
  const profile: BoersePrivateProfile = { name: clean(input.name) };
  if (clean(input.firstName)) profile.firstName = clean(input.firstName);
  if (clean(input.lastName)) profile.lastName = clean(input.lastName);
  if (clean(input.profession)) profile.profession = clean(input.profession);
  if (clean(input.professionSince)) profile.professionSince = clean(input.professionSince);
  return profile;
}

/** Prüft die Kontoangaben einer Privatperson; liefert eine Fehlermeldung oder null. */
export function validatePrivateProfile(profile: BoersePrivateProfile, today: Date = new Date()): string | null {
  if (!profile.name || profile.name.length > 80) {
    return 'Der Anzeigename muss 1 bis 80 Zeichen haben.';
  }
  if ((profile.firstName?.length || 0) > 60 || (profile.lastName?.length || 0) > 60) {
    return 'Vor- und Nachname dürfen je höchstens 60 Zeichen haben.';
  }
  if (Boolean(profile.firstName) !== Boolean(profile.lastName)) {
    return 'Bitte gib Vor- und Nachnamen gemeinsam an oder lasse beide Felder leer.';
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
 * Name, der in einem Fachkräfteeintrag erscheint: standardmäßig der
 * Anzeigename; der vollständige Name nur nach ausdrücklicher Freigabe und
 * wenn Vor- und Nachname im Konto hinterlegt sind.
 */
export function entryDisplayName(
  account: Pick<BoersePrivateProfile, 'name' | 'firstName' | 'lastName'>,
  releaseFullName: boolean
): string {
  if (releaseFullName && account.firstName && account.lastName) {
    return displayName(account.firstName, account.lastName);
  }
  return account.name;
}

/** Löschen ist nur für den gespeicherten Ersteller erlaubt (Beispieleinträge nie). */
export function canDeleteEntry(
  accountId: string | null | undefined,
  entry: Pick<BoerseEntry, 'owner' | 'demo'>
): boolean {
  return Boolean(accountId) && entry.owner === accountId && !entry.demo;
}
