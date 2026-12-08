// Stellenanzeigen der Festivalbörse: Beschäftigungsarten, Arbeitszeitmodelle,
// Vergütungsangaben und die Pflichtfeldprüfung beim Veröffentlichen.
// Entwürfe dürfen unvollständig bleiben; geprüft wird beim (erneuten)
// Veröffentlichen oder Reaktivieren. Reine Funktionen ohne Firebase.

export const employmentTypes = [
  'Festanstellung',
  'Befristete Beschäftigung',
  'Ausbildung',
  'Pflichtpraktikum',
  'Freiwilliges Praktikum',
] as const;

/** Beschäftigungsarten älterer Einträge; nur noch für nicht aktive Zustände gültig. */
export const legacyEmploymentTypes = ['Praktikum', 'Projektbezogene Anstellung'] as const;

export const internshipTypes = ['Pflichtpraktikum', 'Freiwilliges Praktikum'] as const;

export const workTimeModels = ['Vollzeit', 'Teilzeit', 'Vollzeit oder Teilzeit'] as const;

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
 * Formular; hier folgen Beschäftigungsart, Beginn, Arbeitszeitmodell,
 * Vergütungsangabe und Bewerbungsweg.
 */
export function validateJobPublication(input: { type: string; extra: Record<string, string> }): string | null {
  const { type, extra } = input;
  if (!(employmentTypes as readonly string[]).includes(type)) {
    return 'Bitte wähle für die Veröffentlichung eine aktuelle Beschäftigungsart.';
  }
  if (!extra['Beginn']) {
    return 'Bitte gib den Beginn bzw. Einsatzzeitraum an.';
  }
  if (!(workTimeModels as readonly string[]).includes(extra['Arbeitszeitmodell'] || '')) {
    return 'Bitte wähle ein Arbeitszeitmodell (Vollzeit, Teilzeit oder Vollzeit oder Teilzeit).';
  }
  if (extra['VergütungAusnahme']) {
    if (!(internshipTypes as readonly string[]).includes(type)) {
      return '„Unvergütet“ ist nur bei Pflichtpraktika und freiwilligen Praktika mit Angabe der Ausnahme möglich.';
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
