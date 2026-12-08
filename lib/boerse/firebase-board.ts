// Firebase-Anbindung der Festivalbörse: Authentication mit E-Mail/Passwort und
// Cloud Firestore. Portiert aus der Börsenvorlage (firebase-board.mjs) auf das
// gebündelte Firebase-Web-SDK des Projekts. Läuft nur im Browser; auf dem
// Server bleiben app/auth/db null.
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getIdToken,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Firestore,
  type QueryConstraint,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config';
import { entryDisplayName } from './profile';
import type {
  BoerseAccount,
  BoerseEntry,
  BoersePrivateProfile,
  BoerseReport,
  BoerseRole,
  BoerseThread,
} from './types';

const APP_NAME = 'headbang-festivalboerse';

export const configured = (['apiKey', 'authDomain', 'projectId', 'appId'] as const).every((key) =>
  Boolean(firebaseConfig[key])
);

function getApp(): FirebaseApp | null {
  if (!configured || typeof window === 'undefined') return null;
  return getApps().find((app) => app.name === APP_NAME) ?? initializeApp(firebaseConfig, APP_NAME);
}

function getAuthService(): Auth | null {
  const app = getApp();
  return app ? getAuth(app) : null;
}

function getDb(): Firestore {
  const app = getApp();
  if (!app) throw Error('Die Firebase-Web-App-Konfiguration fehlt.');
  return getFirestore(app);
}

const roles: BoerseRole[] = ['Festivalveranstalter', 'Unternehmen', 'Privatperson'];
const path = (name: string, id: string) => doc(getDb(), name, id);
const data = async (name: string, id: string) => (await getDoc(path(name, id))).data();
const rows = async <T>(name: string, ...filters: QueryConstraint[]): Promise<T[]> =>
  (await getDocs(query(collection(getDb(), name), ...filters, limit(100)))).docs.map(
    (snapshot) => ({ ...snapshot.data(), id: snapshot.id }) as T
  );

function requireAuth(): Auth {
  const auth = getAuthService();
  if (!auth) throw Error('Die Firebase-Web-App-Konfiguration fehlt.');
  return auth;
}

export function watch(change: (user: User | null) => void): () => void {
  const auth = getAuthService();
  if (!auth) {
    change(null);
    return () => {};
  }
  auth.languageCode = 'de';
  return onAuthStateChanged(auth, change);
}

export async function register(email: string, password: string): Promise<boolean> {
  const service = requireAuth();
  await setPersistence(service, browserSessionPersistence);
  const credentials = await createUserWithEmailAndPassword(service, email, password);
  try {
    await sendEmailVerification(credentials.user);
  } catch {
    return false;
  }
  return true;
}

export async function login(email: string, password: string): Promise<void> {
  const service = requireAuth();
  await setPersistence(service, browserSessionPersistence);
  await signInWithEmailAndPassword(service, email, password);
}

export const logout = () => signOut(requireAuth());
export const resetPassword = (email: string) => sendPasswordResetEmail(requireAuth(), email);
export function resendVerification() {
  const user = requireAuth().currentUser;
  if (!user) throw Error('Keine angemeldete Nutzerin oder kein angemeldeter Nutzer.');
  return sendEmailVerification(user);
}

export async function refreshUser(): Promise<User | null> {
  const user = requireAuth().currentUser;
  if (!user) return null;
  await reload(user);
  await getIdToken(user, true);
  return user;
}

// Geschütztes Kontodokument einer Privatperson. Vor- und Nachname bleiben
// privat und erscheinen nur nach ausdrücklicher Freigabe in einem Eintrag.
// Geburtsdatum und Alter werden nirgends gespeichert.
function privateUserDoc(personal: BoersePrivateProfile): DocumentData {
  return {
    name: personal.name,
    role: 'Privatperson',
    ...(personal.firstName ? { firstName: personal.firstName } : {}),
    ...(personal.lastName ? { lastName: personal.lastName } : {}),
    ...(personal.profession ? { profession: personal.profession } : {}),
    ...(personal.professionSince ? { professionSince: personal.professionSince } : {}),
  };
}

// Kontoangaben, die in eigenen Fachkräfteeinträgen gespiegelt werden.
function entryFieldsFromAccount(personal: BoersePrivateProfile, entry: BoerseEntry): DocumentData {
  const extra = { ...entry.extra };
  delete extra['Beruf'];
  delete extra['Im Beruf seit'];
  if (personal.profession) extra['Beruf'] = personal.profession;
  if (personal.professionSince) extra['Im Beruf seit'] = personal.professionSince;
  return {
    name: entryDisplayName(personal, entry.fullName === true),
    extra,
    updatedAt: serverTimestamp(),
  };
}

export async function createProfile(role: string, name: string, personal?: BoersePrivateProfile): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user?.emailVerified || !roles.includes(role as BoerseRole)) {
    throw Error('Bitte bestätige zuerst deine E-Mail-Adresse.');
  }
  if (role === 'Privatperson') {
    if (!personal) throw Error('Die Kontoangaben fehlen.');
    await setDoc(path('boerseUsers', user.uid), privateUserDoc(personal));
    return;
  }
  if (!name.trim()) throw Error('Bitte gib einen Anzeigenamen an.');
  await setDoc(path('boerseUsers', user.uid), { name: name.trim(), role });
}

// Aktualisiert das Privatkonto und spiegelt Anzeigename bzw. freigegebenen
// vollständigen Namen, Beruf und Berufseinstiegsjahr in die eigenen
// Fachkräfteeinträge (moderierte bleiben unverändert).
export async function savePrivateProfile(personal: BoersePrivateProfile, account: BoerseAccount): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user || user.uid !== account.id || account.role !== 'Privatperson') {
    throw Error('Nur das eigene Privatkonto kann bearbeitet werden.');
  }
  await setDoc(path('boerseUsers', user.uid), privateUserDoc(personal));
  const own = await rows<BoerseEntry>('boerseEntries', where('owner', '==', user.uid));
  await Promise.all(
    own
      .filter((entry) => entry.section === 'fachkraefte' && entry.state !== 'Ausgeblendet' && !entry.demo)
      .map((entry) => updateDoc(path('boerseEntries', entry.id), entryFieldsFromAccount(personal, entry)))
  );
}

export async function getAccount(user: User | null): Promise<BoerseAccount | null> {
  if (!user?.emailVerified) return null;
  const [profile, approval, admin] = await Promise.all([
    data('boerseUsers', user.uid),
    data('boerseApprovals', user.uid),
    data('boerseAdmins', user.uid),
  ]);
  if (admin?.enabled === true) {
    return { id: user.uid, name: (profile?.name as string) || 'Vereinsadmin', role: 'Vereinsadmin' };
  }
  if (!profile) return null;
  return {
    id: user.uid,
    name: profile.name as string,
    role: profile.role as BoerseRole,
    approved: approval?.role === profile.role,
    firstName: profile.firstName as string | undefined,
    lastName: profile.lastName as string | undefined,
    profession: profile.profession as string | undefined,
    professionSince: profile.professionSince as string | undefined,
  };
}

export async function listEntries(account: BoerseAccount | null): Promise<BoerseEntry[]> {
  const active = where('state', '==', 'Aktiv');
  const groups = ['jobs', 'auftraege', 'dienstleister'];
  if (account?.approved || account?.role === 'Vereinsadmin') groups.push('fachkraefte');
  const lists = await Promise.all([
    ...groups.map((section) => rows<BoerseEntry>('boerseEntries', active, where('section', '==', section))),
    ...(account ? [rows<BoerseEntry>('boerseEntries', where('owner', '==', account.id))] : []),
    ...(account?.role === 'Vereinsadmin' ? [rows<BoerseEntry>('boerseEntries')] : []),
  ]);
  const unique = new Map(lists.flat().map((entry) => [entry.id, entry]));
  return [...unique.values()].sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
}

export async function saveEntry(entry: BoerseEntry, isEdit: boolean): Promise<void> {
  const { id, ...body } = entry;
  const record = { ...body, updatedAt: serverTimestamp() };
  const ref = path('boerseEntries', id);
  if (isEdit) await updateDoc(ref, record as DocumentData);
  else await setDoc(ref, record);
}

export const changeState = (id: string, state: string) =>
  updateDoc(path('boerseEntries', id), { state, updatedAt: serverTimestamp() });

// Löscht einen eigenen Eintrag endgültig. Verknüpfte Unterhaltungen bleiben
// erhalten und werden vorher als „Eintrag gelöscht“ markiert; eine
// hinterlegte Kontaktadresse wird mit entfernt.
export async function deleteEntry(entry: BoerseEntry, account: BoerseAccount): Promise<void> {
  if (entry.owner !== account.id) throw Error('Nur eigene Einträge können gelöscht werden.');
  const threads = await rows<BoerseThread>('boerseThreads', where('participants', 'array-contains', account.id));
  await Promise.all(
    threads
      .filter((thread) => thread.entryId === entry.id && !thread.entryDeleted)
      .map((thread) => updateDoc(path('boerseThreads', thread.id), { entryDeleted: true }))
  );
  await clearEntryContact(entry.id);
  await deleteDoc(path('boerseEntries', entry.id));
}

// Freiwillige separate Kontaktadresse eines Eintrags. Sie liegt getrennt vom
// Anzeigendokument in boerseEntryContacts und ist laut Regeln nur für den
// Ersteller, die Moderation und Konten lesbar, die den Eintrag kontaktieren
// dürfen. Die Firebase-Anmeldeadresse wird nie automatisch übernommen.
export async function saveEntryContact(entryId: string, email: string, account: BoerseAccount): Promise<void> {
  await setDoc(path('boerseEntryContacts', entryId), { owner: account.id, email });
}

export async function clearEntryContact(entryId: string): Promise<void> {
  const existing = await getDoc(path('boerseEntryContacts', entryId));
  if (existing.exists()) await deleteDoc(path('boerseEntryContacts', entryId));
}

export async function getEntryContact(entryId: string): Promise<string | null> {
  try {
    const record = await data('boerseEntryContacts', entryId);
    return typeof record?.email === 'string' && record.email ? record.email : null;
  } catch {
    return null;
  }
}

export async function listMessages(account: BoerseAccount | null): Promise<BoerseThread[]> {
  if (!account || account.role === 'Vereinsadmin') return [];
  const threads = await rows<BoerseThread>('boerseThreads', where('participants', 'array-contains', account.id));
  const sorted = threads.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  return Promise.all(
    sorted.map(async (thread) => {
      const replies = await getDocs(
        query(collection(path('boerseThreads', thread.id), 'replies'), orderBy('createdAt'), limit(100))
      );
      return { ...thread, replies: replies.docs.map((item) => item.data() as BoerseThread['replies'][number]) };
    })
  );
}

export function startThread(
  item: BoerseEntry,
  action: string,
  text: string,
  price: string | undefined,
  account: BoerseAccount
) {
  return addDoc(collection(getDb(), 'boerseThreads'), {
    entryId: item.id,
    title: item.title,
    from: account.id,
    fromName: account.name,
    to: item.owner,
    participants: [account.id, item.owner],
    action,
    text,
    price: price || '',
    createdAt: serverTimestamp(),
  });
}

export function replyTo(id: string, text: string, account: BoerseAccount) {
  return addDoc(collection(path('boerseThreads', id), 'replies'), {
    from: account.id,
    name: account.name,
    text,
    createdAt: serverTimestamp(),
  });
}

export const listReports = () => rows<BoerseReport>('boerseReports');
export const reportEntry = (item: BoerseEntry, reason: string, account: BoerseAccount) =>
  addDoc(collection(getDb(), 'boerseReports'), {
    entryId: item.id,
    title: item.title,
    reason,
    reporter: account.id,
    status: 'Offen',
    createdAt: serverTimestamp(),
  });
export const resolveReport = (id: string) => updateDoc(path('boerseReports', id), { status: 'Bearbeitet' });
