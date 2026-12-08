// Gemeinsame Typen der Festivalbörse (Client).

export type BoerseSection = 'jobs' | 'auftraege' | 'dienstleister' | 'fachkraefte';

export type BoerseRole = 'Festivalveranstalter' | 'Unternehmen' | 'Privatperson' | 'Vereinsadmin';

export interface BoerseAccount {
  id: string;
  name: string;
  role: BoerseRole;
  approved?: boolean;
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
}

export interface BoerseReport {
  id: string;
  entryId: string;
  title: string;
  reason: string;
  reporter: string;
  status: string;
}
