// Gemeinsame Typen der Festivalbörse (Client).

export type BoerseSection = 'jobs' | 'auftraege' | 'dienstleister' | 'fachkraefte';

export type BoerseRole = 'Festivalveranstalter' | 'Unternehmen' | 'Privatperson' | 'Vereinsadmin';

export interface BoerseAccount {
  id: string;
  name: string;
  role: BoerseRole;
  approved?: boolean;
  firstName?: string;
  lastName?: string;
  /** Nur im geschützten Kontodokument (boerseUsers), nie in Einträgen. */
  birthdate?: string;
  profession?: string;
  professionSince?: string;
}

/** Kontoangaben einer Privatperson (geschütztes Kontoprofil in boerseUsers). */
export interface BoersePrivateProfile {
  firstName: string;
  lastName: string;
  /** ISO-Datum JJJJ-MM-TT; bleibt im geschützten Konto. */
  birthdate: string;
  profession?: string;
  professionSince?: string;
}

/**
 * Abgeleitete Angaben in boerseProfiles, die über freigegebene
 * Fachkräfteeinträge sichtbar sind. Enthält bewusst kein Geburtsdatum,
 * sondern nur das Alter in vollendeten Jahren.
 */
export interface BoersePublicProfile {
  firstName: string;
  lastName: string;
  age?: number;
  profession?: string;
  professionSince?: string;
}

export interface BoerseEntry {
  id: string;
  owner: string;
  section: BoerseSection;
  title: string;
  name: string;
  place: string;
  trade: string;
  type: string;
  description: string;
  state: string;
  extra: Record<string, string>;
  updatedAt?: { seconds?: number } | null;
  demo?: boolean;
}

export interface BoerseReply {
  from: string;
  name: string;
  text: string;
}

export interface BoerseThread {
  id: string;
  entryId: string;
  title: string;
  from: string;
  fromName: string;
  to: string;
  participants: string[];
  action: string;
  text: string;
  price: string;
  createdAt?: { seconds?: number } | null;
  replies: BoerseReply[];
  /** Vom Eigentümer beim Löschen des Eintrags gesetzt; Unterhaltung bleibt erhalten. */
  entryDeleted?: boolean;
}

export interface BoerseReport {
  id: string;
  entryId: string;
  title: string;
  reason: string;
  reporter: string;
  status: string;
}
