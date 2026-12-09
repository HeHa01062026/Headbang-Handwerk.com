// Firebase-Anbindung der Festivalbörse: Authentication mit E-Mail/Passwort und
// Cloud Firestore. Portiert aus der Börsenvorlage (firebase-board.mjs) auf das
// gebündelte Firebase-Web-SDK des Projekts. Läuft nur im Browser; auf dem
// Server bleiben app/auth/db null.
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  getIdToken,
  onAuthStateChanged,
  reauthenticateWithCredential,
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
  onSnapshot,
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
import { deleteObject, getBlob, getStorage, ref, uploadBytes } from 'firebase/storage';
import { firebaseConfig } from './firebase-config';
import { unreadThreadIds } from './messages';
import { accountFromSnapshots, buildOrgDisplayName, entryDisplayName, validateImageFile } from './profile';
import type {
  BoerseAccount,
  BoerseEntry,
  BoerseOrgProfile,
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

// Diagnose fehlgeschlagener Firestore-Zugriffe. Protokolliert werden bewusst
// nur der Vorgang, der Collection-Name und der Firebase-Fehlercode – keine
// Nutzerdaten, Dokument-IDs oder Fehlermeldungstexte.
export type BoerseLoadFailure = { operation: string; collection: string; code: string; scope?: string };

const firebaseErrorCode = (error: unknown): string =>
  typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : 'unknown';

function logLoadFailure(operation: string, collection: string, error: unknown, scope?: string): BoerseLoadFailure {
  const code = firebaseErrorCode(error);
  console.error('Festivalbörse: ' + operation + ' – Collection „' + collection + '“ – Fehlercode „' + code + '“');
  return { operation, collection, code, ...(scope ? { scope } : {}) };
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

// Kontodokument einer Organisation: Anzeigename wird aus Organisationsname
// und (sofern nicht enthaltener) Rechtsform zusammengesetzt.
function orgUserDoc(role: string, org: BoerseOrgProfile): DocumentData {
  const orgName = org.orgName.trim();
  const legalForm = (org.legalForm || '').trim();
  return {
    name: buildOrgDisplayName(orgName, legalForm),
    role,
    orgName,
    ...(legalForm ? { legalForm } : {}),
  };
}

// Ein abgelehnter Profil-Schreibzugriff wird konkret benannt: Betroffen ist
// das eigene Kontodokument in boerseUsers. Häufigste Ursache sind veraltete
// veröffentlichte Firestore-Regeln, deren hhOrgUser die Profilfelder
// orgName/legalForm noch nicht erlaubt (siehe docs/boerse-rules.fragment).
function profileWriteError(error: unknown, fields: string): unknown {
  if (firebaseErrorCode(error) !== 'permission-denied') return error;
  logLoadFailure('Profil speichern', 'boerseUsers', error);
  return Error(
    'Das Speichern deines Profils wurde abgelehnt (Schreibzugriff auf dein Kontodokument in „boerseUsers“, Fehlercode permission-denied). ' +
      'Die veröffentlichten Börsen-Regeln müssen die Profilfelder ' + fields + ' erlauben. Bitte wende dich an den Verein, falls der Fehler bestehen bleibt.'
  );
}

const orgProfileFields = 'name, role, orgName und legalForm';
const privateProfileFields = 'name, role, firstName, lastName, profession und professionSince';

export async function createProfile(role: string, org?: BoerseOrgProfile, personal?: BoersePrivateProfile): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user?.emailVerified || !roles.includes(role as BoerseRole)) {
    throw Error('Bitte bestätige zuerst deine E-Mail-Adresse.');
  }
  if (role === 'Privatperson') {
    if (!personal) throw Error('Die Kontoangaben fehlen.');
    try {
      await setDoc(path('boerseUsers', user.uid), privateUserDoc(personal));
    } catch (error) {
      throw profileWriteError(error, privateProfileFields);
    }
    return;
  }
  if (!org?.orgName.trim()) throw Error('Bitte gib den Namen der Organisation an.');
  try {
    await setDoc(path('boerseUsers', user.uid), orgUserDoc(role, org));
  } catch (error) {
    throw profileWriteError(error, orgProfileFields);
  }
}

// Aktualisiert das Organisationsprofil (Name und Rechtsform). Die Rolle bleibt
// unverändert; Freigaben oder Rechte entstehen dadurch nicht.
export async function saveOrgProfile(org: BoerseOrgProfile, account: BoerseAccount): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user || user.uid !== account.id || !['Festivalveranstalter', 'Unternehmen'].includes(account.role)) {
    throw Error('Nur das eigene Organisationskonto kann bearbeitet werden.');
  }
  try {
    await setDoc(path('boerseUsers', user.uid), orgUserDoc(account.role, org));
  } catch (error) {
    throw profileWriteError(error, orgProfileFields);
  }
}

// Aktualisiert das Privatkonto und spiegelt Anzeigename bzw. freigegebenen
// vollständigen Namen, Beruf und Berufseinstiegsjahr in die eigenen
// Fachkräfteeinträge (moderierte bleiben unverändert).
export async function savePrivateProfile(personal: BoersePrivateProfile, account: BoerseAccount): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user || user.uid !== account.id || account.role !== 'Privatperson') {
    throw Error('Nur das eigene Privatkonto kann bearbeitet werden.');
  }
  try {
    await setDoc(path('boerseUsers', user.uid), privateUserDoc(personal));
  } catch (error) {
    throw profileWriteError(error, privateProfileFields);
  }
  const own = await rows<BoerseEntry>('boerseEntries', where('owner', '==', user.uid));
  await Promise.all(
    own
      .filter((entry) => entry.section === 'fachkraefte' && entry.state !== 'Ausgeblendet' && !entry.demo)
      .map((entry) => updateDoc(path('boerseEntries', entry.id), entryFieldsFromAccount(personal, entry)))
  );
}

export async function getAccount(user: User | null): Promise<BoerseAccount | null> {
  if (!user?.emailVerified) return null;
  // Zugriffe getrennt prüfen: Nur wenn das eigene Profil nicht gelesen werden
  // kann, scheitert der Kontoaufbau. Der Adminstatus ist eine Zusatzabfrage –
  // schlägt sie fehl, gilt das Konto als Nicht-Admin und das geladene Profil
  // bleibt vollständig nutzbar.
  let profile: DocumentData | undefined;
  try {
    profile = await data('boerseUsers', user.uid);
  } catch (error) {
    logLoadFailure('Eigenes Profil lesen', 'boerseUsers', error);
    throw error;
  }
  let admin: DocumentData | undefined;
  try {
    admin = await data('boerseAdmins', user.uid);
  } catch (error) {
    logLoadFailure('Adminstatus lesen', 'boerseAdmins', error);
    admin = undefined;
  }
  return accountFromSnapshots(user.uid, profile, admin);
}

const orgRoles: BoerseRole[] = ['Festivalveranstalter', 'Unternehmen'];

export type BoerseEntriesResult = { entries: BoerseEntry[]; failures: BoerseLoadFailure[] };

export async function listEntries(account: BoerseAccount | null): Promise<BoerseEntriesResult> {
  const active = where('state', '==', 'Aktiv');
  const groups = ['jobs', 'auftraege', 'dienstleister'];
  // Fachkräfteprofile sind rollenbasiert für Organisationen und die
  // Moderation sichtbar; eine manuelle Vereinsfreigabe gibt es nicht mehr.
  if (account && (orgRoles.includes(account.role) || account.role === 'Vereinsadmin')) groups.push('fachkraefte');
  // Jede Abfrage einzeln absichern: Scheitert eine (z. B. mangels
  // Berechtigung), bleiben die übrigen Bereiche und das Konto nutzbar; der
  // Fehler wird protokolliert und dem betroffenen Bereich zugeordnet.
  const failures: BoerseLoadFailure[] = [];
  const guarded = (operation: string, scope: string, load: Promise<BoerseEntry[]>) =>
    load.catch((error) => {
      failures.push(logLoadFailure(operation, 'boerseEntries', error, scope));
      return [] as BoerseEntry[];
    });
  const lists = await Promise.all([
    ...groups.map((section) =>
      guarded('Aktive Einträge laden', section, rows<BoerseEntry>('boerseEntries', active, where('section', '==', section)))
    ),
    ...(account
      ? [guarded('Eigene Einträge laden', 'eigene', rows<BoerseEntry>('boerseEntries', where('owner', '==', account.id)))]
      : []),
    ...(account?.role === 'Vereinsadmin' ? [guarded('Alle Einträge laden', 'alle', rows<BoerseEntry>('boerseEntries'))] : []),
  ]);
  const unique = new Map(lists.flat().map((entry) => [entry.id, entry]));
  const entries = [...unique.values()].sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  return { entries, failures };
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
  try {
    const threads = await rows<BoerseThread>('boerseThreads', where('participants', 'array-contains', account.id));
    const sorted = threads.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return await Promise.all(
      sorted.map(async (thread) => {
        const replies = await getDocs(
          query(collection(path('boerseThreads', thread.id), 'replies'), orderBy('createdAt'), limit(100))
        );
        return { ...thread, replies: replies.docs.map((item) => item.data() as BoerseThread['replies'][number]) };
      })
    );
  } catch (error) {
    logLoadFailure('Nachrichten laden', 'boerseThreads', error);
    throw error;
  }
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

export async function replyTo(id: string, text: string, account: BoerseAccount): Promise<void> {
  await addDoc(collection(path('boerseThreads', id), 'replies'), {
    from: account.id,
    name: account.name,
    text,
    createdAt: serverTimestamp(),
  });
  // Metadaten für den Ungelesen-Status am Thread. Schlägt nur dieses Update
  // fehl, bleibt die Antwort trotzdem gespeichert.
  try {
    await updateDoc(path('boerseThreads', id), { lastMessageAt: serverTimestamp(), lastFrom: account.id });
  } catch (error) {
    logLoadFailure('Antwort-Metadaten speichern', 'boerseThreads', error);
  }
}

/** Markiert die Unterhaltungen für das eigene Konto als gelesen. */
export async function markThreadsRead(account: BoerseAccount, ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id) => updateDoc(path('boerseThreads', id), { ['readAt.' + account.id]: serverTimestamp() }))
  );
}

/** Beobachtet die eigenen Unterhaltungen und meldet ungelesene Thread-Ids live. */
export function watchUnread(account: BoerseAccount | null, onChange: (ids: string[]) => void): () => void {
  if (!account || account.role === 'Vereinsadmin' || !configured || typeof window === 'undefined') {
    onChange([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(getDb(), 'boerseThreads'), where('participants', 'array-contains', account.id), limit(100)),
    (snapshot) =>
      onChange(
        unreadThreadIds(
          snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as BoerseThread),
          account.id
        )
      ),
    (error) => {
      logLoadFailure('Ungelesen-Status beobachten', 'boerseThreads', error);
      onChange([]);
    }
  );
}

export async function listReports(): Promise<BoerseReport[]> {
  try {
    return await rows<BoerseReport>('boerseReports');
  } catch (error) {
    logLoadFailure('Meldungen laden', 'boerseReports', error);
    throw error;
  }
}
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

// --- Logos und Profilbilder -------------------------------------------------
// Bilder liegen im Firebase Storage unter boerse/logos/{uid} (öffentlich
// lesbar, erscheint in Einträgen) bzw. boerse/avatars/{uid} (privat; lesbar
// nur für Kontoinhaber und Organisationsrollen, siehe
// docs/boerse-storage-rules.fragment). Gelesen wird über das SDK (getBlob),
// nicht über frei abrufbare Download-URLs; Dateityp und -größe erzwingen die
// Storage-Regeln serverseitig.

export type BoerseImageKind = 'logo' | 'avatar';

export const storageConfigured = configured && Boolean(firebaseConfig.storageBucket);

function imageRef(kind: BoerseImageKind, uid: string) {
  const app = getApp();
  if (!app || !firebaseConfig.storageBucket) throw Error('Der Storage-Bucket der Börse ist nicht konfiguriert.');
  return ref(getStorage(app), 'boerse/' + (kind === 'logo' ? 'logos' : 'avatars') + '/' + uid);
}

export async function uploadBoerseImage(kind: BoerseImageKind, file: File, account: BoerseAccount): Promise<void> {
  const problem = validateImageFile(file);
  if (problem) throw Error(problem);
  await uploadBytes(imageRef(kind, account.id), file, { contentType: file.type });
}

export async function removeBoerseImage(kind: BoerseImageKind, account: BoerseAccount): Promise<void> {
  try {
    await deleteObject(imageRef(kind, account.id));
  } catch (error) {
    if ((error as { code?: string })?.code === 'storage/object-not-found') return;
    throw error;
  }
}

// Liefert eine Objekt-URL für die Anzeige oder null, wenn kein Bild vorhanden
// oder der Zugriff laut Storage-Regeln nicht erlaubt ist.
export async function loadBoerseImage(kind: BoerseImageKind, uid: string): Promise<string | null> {
  if (!storageConfigured) return null;
  try {
    const blob = await getBlob(imageRef(kind, uid));
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

// --- Börsenkonto löschen ----------------------------------------------------

// Frische Anmeldung für die Kontolöschung (Passwort wird nur an Firebase
// übergeben, nie an den Vereinsserver).
export async function reauthenticate(password: string): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user?.email) throw Error('Keine angemeldete Nutzerin oder kein angemeldeter Nutzer.');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
}

// Stößt die serverseitige Löschung an. Der Endpunkt leitet die UID
// ausschließlich aus dem verifizierten ID-Token ab; der Browser übergibt
// keine Ziel-UID. Nach Erfolg wird die Börsensitzung beendet.
export async function deleteAccount(): Promise<void> {
  const user = requireAuth().currentUser;
  if (!user) throw Error('Keine angemeldete Nutzerin oder kein angemeldeter Nutzer.');
  const token = await getIdToken(user, true);
  const response = await fetch('/api/boerse/delete-account', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw Error(body?.error || 'Das Konto konnte nicht gelöscht werden. Bitte versuche es erneut.');
  }
  // Der Auth-Nutzer wurde serverseitig entfernt; lokale Sitzung beenden.
  await signOut(requireAuth()).catch(() => {});
}
