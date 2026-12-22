// Serverseitige Löschung eines Börsenkontos über das Firebase Admin SDK.
//
// Sicherheitsmodell:
// - Die UID stammt ausschließlich aus dem verifizierten Firebase-ID-Token
//   (Authorization: Bearer …); der Browser kann keine Ziel-UID vorgeben.
// - Es wird eine frische Anmeldung verlangt (auth_time), die der Client über
//   eine erneute Passworteingabe herstellt.
// - Firebase Authentication wird in diesem Projekt ausschließlich von der
//   Börse genutzt (reines Börsenkonto); der Auth-Nutzer wird deshalb erst
//   nach vollständiger Bereinigung der Börsendaten gelöscht.
//
// Umfang der Bereinigung (wiederholbar nach Teilfehlern, alle Schritte
// idempotent): Sperrmarkierung (deleting) im Kontoprofil, sämtliche eigenen
// Einträge (Entwürfe, aktive, archivierte, moderierte) samt
// boerseEntryContacts, Markierung verknüpfter Unterhaltungen als
// „Eintrag gelöscht“, Logo/Profilbild im Storage, boerseApprovals- und
// boerseAdmins-Dokumente sowie das Kontoprofil selbst. Unterhaltungen,
// Antworten und Meldungen anderer Konten bleiben erhalten; eigene
// Meldungen bleiben für die Moderation bestehen.
import { NextResponse } from 'next/server';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { isFreshLogin } from '@/lib/boerse/delete-account';
import { getFirebaseDb, getFirebaseStorageBucketCandidates, hasFirebaseConfig } from '@/lib/cms/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function deleteStoredImages(uid: string): Promise<void> {
  for (const bucketName of getFirebaseStorageBucketCandidates()) {
    try {
      const bucket = getStorage().bucket(bucketName);
      await bucket.file(`boerse/logos/${uid}`).delete({ ignoreNotFound: true });
      await bucket.file(`boerse/avatars/${uid}`).delete({ ignoreNotFound: true });
      return;
    } catch {
      // Nächsten Bucket-Kandidaten versuchen; fehlende Buckets sind kein Abbruchgrund.
    }
  }
}

export async function POST(request: Request) {
  if (!hasFirebaseConfig()) {
    return NextResponse.json({ error: 'Firebase ist serverseitig nicht konfiguriert.' }, { status: 503 });
  }
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Anmeldung erforderlich.' }, { status: 401 });
  }

  let db: ReturnType<typeof getFirebaseDb>;
  let decoded;
  try {
    db = getFirebaseDb();
    decoded = await getAuth().verifyIdToken(token, true);
  } catch {
    return NextResponse.json({ error: 'Die Anmeldung konnte nicht geprüft werden.' }, { status: 401 });
  }
  if (!decoded.email_verified) {
    return NextResponse.json({ error: 'Bitte bestätige zuerst deine E-Mail-Adresse.' }, { status: 403 });
  }
  if (!isFreshLogin(decoded.auth_time, Math.floor(Date.now() / 1000))) {
    return NextResponse.json(
      { error: 'Bitte bestätige die Löschung mit einer frischen Anmeldung.', code: 'reauth-required' },
      { status: 401 }
    );
  }
  const uid = decoded.uid;

  try {
    // 1. Konto sperren: Die Firestore-Regeln verweigern mit gesetzter
    //    deleting-Markierung neue Einträge und Kontoänderungen.
    await db.doc(`boerseUsers/${uid}`).set({ deleting: true }, { merge: true });

    // 2. Eigene Einträge löschen; verknüpfte Unterhaltungen vorher markieren,
    //    damit die andere Seite den Verlauf weiterhin einordnen kann.
    const entries = await db.collection('boerseEntries').where('owner', '==', uid).get();
    for (const entry of entries.docs) {
      const threads = await db.collection('boerseThreads').where('entryId', '==', entry.id).get();
      for (const thread of threads.docs) {
        if (thread.get('entryDeleted') !== true) await thread.ref.update({ entryDeleted: true });
      }
      await db.doc(`boerseEntryContacts/${entry.id}`).delete();
      await entry.ref.delete();
    }

    // 3. Logo bzw. Profilbild entfernen.
    await deleteStoredImages(uid);

    // 4. Börsenfreigaben/-rechte und zuletzt das Kontoprofil entfernen.
    await db.doc(`boerseApprovals/${uid}`).delete();
    await db.doc(`boerseAdmins/${uid}`).delete();
    await db.doc(`boerseUsers/${uid}`).delete();

    // 5. Reines Börsenkonto: Auth-Nutzer erst nach vollständiger Bereinigung löschen.
    await getAuth().deleteUser(uid);
  } catch {
    return NextResponse.json(
      { error: 'Die Löschung konnte nicht abgeschlossen werden. Bitte versuche es erneut.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
