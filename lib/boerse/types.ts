// Gemeinsame Typen der Festivalbörse (Client).

export type BoerseSection = 'jobs' | 'auftraege' | 'dienstleister' | 'fachkraefte';

export type BoerseRole = 'Festivalveranstalter' | 'Unternehmen' | 'Privatperson' | 'Vereinsadmin';

export interface BoerseAccount {
  id: string;
  name: string;
  role: BoerseRole;
  /** Vor- und Nachname bleiben privat im Konto, bis sie je Eintrag freigegeben werden. */
  firstName?: string;
  lastName?: string;
  profession?: string;
  professionSince?: string;
  /** Organisationen: getrennter Organisationsname und freiwillige Rechtsform. */
  orgName?: string;
  legalForm?: string;
}

/** Kontoangaben einer Privatperson (geschütztes Kontoprofil in boerseUsers). */
export interface BoersePrivateProfile {
  /** Anzeigename; Standard in freigegebenen Einträgen. */
  name: string;
  firstName?: string;
  lastName?: string;
  profession?: string;
  professionSince?: string;
}

/** Kontoangaben einer Organisation (Unternehmen oder Festivalveranstalter). */
export interface BoerseOrgProfile {
  orgName: string;
  /** Freiwillig; „Sonstige“ erlaubt eine eigene Bezeichnung. */
  legalForm?: string;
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
  /**
   * Nur Fachkräfteprofile: true, wenn die Privatperson ausdrücklich den
   * vollständigen Namen statt des Anzeigenamens freigegeben hat.
   */
  fullName?: boolean;
  /**
   * Nur Fachkräfteprofile: true, wenn das private Profilbild für diesen
   * Eintrag ausdrücklich mitfreigegeben wurde.
   */
  photo?: boolean;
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
  /** Zeitpunkt der letzten Antwort; bei Erstnachrichten greift createdAt. */
  lastMessageAt?: { seconds?: number } | null;
  /** Absender der letzten Antwort; bei Erstnachrichten greift from. */
  lastFrom?: string;
  /** Zuletzt-gelesen-Zeitpunkt je Teilnehmer (Uid → Zeitstempel). */
  readAt?: Record<string, { seconds?: number } | null>;
}

export interface BoerseReport {
  id: string;
  entryId: string;
  title: string;
  reason: string;
  reporter: string;
  status: string;
}
