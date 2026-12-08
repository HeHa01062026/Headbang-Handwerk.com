// Stellenanzeigen der Festivalbörse: Beschäftigungsarten, Arbeitszeitmodelle,
// Vergütungsangaben und die Pflichtfeldprüfung beim Veröffentlichen.
// Entwürfe dürfen unvollständig bleiben; geprüft wird beim (erneuten)
// Veröffentlichen oder Reaktivieren. Reine Funktionen ohne Firebase.

export const employmentTypes = [
  'Festanstellung (unbefristet)',
  'Befristete Beschäftigung',
  'Praktikum',
  'Ausbildung',
] as const;

/** Bei „Praktikum“ wird die Art im Unterfeld „Praktikumsart“ erfasst. */
export const internshipKinds = ['Pflichtpraktikum', 'Freiwilliges Praktikum'] as const;

/**
 * Beschäftigungsarten älterer Einträge. Sie bleiben anzeig- und (in nicht
 * aktiven Zuständen) speicherbar; beim Bearbeiten werden sie, soweit
 * eindeutig, auf die aktuellen Arten abgebildet.
 */
export const legacyEmploymentTypes = [
  'Festanstellung',
  'Pflichtpraktikum',
  'Freiwilliges Praktikum',
  'Projektbezogene Anstellung',
] as const;

/**
 * Bildet ältere Beschäftigungsarten für Formular und Filter auf die aktuellen
 * ab. Nicht eindeutige Altwerte (z. B. „Projektbezogene Anstellung“) bleiben
 * unverändert und müssen beim erneuten Veröffentlichen neu gewählt werden.
 */
export function normalizeEmploymentType(value: string): string {
  if (value === 'Festanstellung') return 'Festanstellung (unbefristet)';
  if (value === 'Pflichtpraktikum' || value === 'Freiwilliges Praktikum') return 'Praktikum';
  return value;
}

/** Praktikumsart, die sich aus einer älteren Beschäftigungsart ergibt. */
export function internshipKindFromLegacyType(value: string): string {
  return value === 'Pflichtpraktikum' || value === 'Freiwilliges Praktikum' ? value : '';
}

/** Vergleich für den Beschäftigungsart-Filter; ältere Werte zählen zur neuen Art. */
export function employmentTypeMatchesFilter(entryType: string, filterType: string): boolean {
  if (!filterType) return true;
  return normalizeEmploymentType(entryType) === normalizeEmploymentType(filterType);
}

export const workTimeModels = ['Vollzeit', 'Teilzeit', 'Vollzeit oder Teilzeit'] as const;

/**
 * Freiwillige Angabe der gesuchten Qualifikation einer Stellenanzeige.
 * Den konkreten Beruf oder Abschluss beschreibt das Feld „Voraussetzungen“.
 * Anzeigen ohne diese Angabe bleiben gültig.
 */
export const qualificationLevels = [
  'Fachkraft',
  'Quereinstieg möglich',
  'Keine bestimmte Qualifikation erforderlich',
] as const;

/** Vergleich für den Qualifikationsfilter; ohne Filter zählen alle Anzeigen. */
export function qualificationMatchesFilter(extra: Record<string, string>, filter: string): boolean {
  if (!filter) return true;
  return (extra['Gesuchte Qualifikation'] || '') === filter;
}

export const payUnits = ['€ pro Stunde', '€ pro Monat', '€ pro Jahr'] as const;

/** Bei Ausbildung heißt die Vergütungsangabe „Ausbildungsvergütung“. */
export const payFieldLabel = (type: string) =>
  type === 'Ausbildung' ? 'Ausbildungsvergütung' : 'Vergütung (brutto)';

export const unpaidHint =
  'Unvergütet ist nur bei Praktika mit gesetzlicher Ausnahme zulässig (z. B. Pflichtpraktikum laut Studien- oder Prüfungsordnung). Der Arbeitgeber bzw. Veranstalter prüft die Voraussetzungen.';

/** Vergütungszeile aus den strukturierten Angaben eines Eintrags. */
export function composePayText(extra: Record<string, string>): string | null {
  if (extra['VergütungAusnahme']) return 'Unvergütet (' + extra['VergütungAusnahme'] + ')';
  if (!extra['VergütungVon']) return null;
  const range = extra['VergütungBis'] ? extra['VergütungVon'] + ' bis ' + extra['VergütungBis'] : extra['VergütungVon'];
  return extra['VergütungEinheit'] ? range + ' ' + extra['VergütungEinheit'] : range;
}

/**
 * Pflichtfelder beim Veröffentlichen einer Stellenanzeige. Stellenbezeichnung,
 * Arbeitgeber bzw. Veranstalter, Tätigkeit und Einsatzort prüft bereits das
 * Formular; hier folgen Beschäftigungsart (inkl. Praktikumsart), Beginn,
 * Arbeitszeitmodell, Vergütungsangabe und Bewerbungsweg.
 */
export function validateJobPublication(input: { type: string; extra: Record<string, string> }): string | null {
  const { type, extra } = input;
  if (!(employmentTypes as readonly string[]).includes(type)) {
    return 'Bitte wähle für die Veröffentlichung eine aktuelle Beschäftigungsart.';
  }
  if (type === 'Praktikum' && !(internshipKinds as readonly string[]).includes(extra['Praktikumsart'] || '')) {
    return 'Bitte wähle die Praktikumsart (Pflichtpraktikum oder Freiwilliges Praktikum).';
  }
  if (!extra['Beginn']) {
    return 'Bitte gib den Beginn bzw. Einsatzzeitraum an.';
  }
  if (!(workTimeModels as readonly string[]).includes(extra['Arbeitszeitmodell'] || '')) {
    return 'Bitte wähle ein Arbeitszeitmodell (Vollzeit, Teilzeit oder Vollzeit oder Teilzeit).';
  }
  if (extra['VergütungAusnahme']) {
    if (type !== 'Praktikum') {
      return '„Unvergütet“ ist nur bei Praktika mit Angabe der Ausnahme möglich.';
    }
    if (extra['VergütungVon']) {
      return 'Bitte gib entweder eine Vergütung oder „Unvergütet“ mit Ausnahme an.';
    }
  } else if (!extra['VergütungVon'] || !(payUnits as readonly string[]).includes(extra['VergütungEinheit'] || '')) {
    return 'Bitte gib die Bruttovergütung als Betrag oder Spanne mit Einheit an.';
  }
  if (!extra['Bewerbungsweg']) {
    return 'Bitte gib den Bewerbungsweg an.';
  }
  return null;
}
