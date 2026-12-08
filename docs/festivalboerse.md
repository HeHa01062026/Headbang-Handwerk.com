# Festivalbörse (/boerse)

Die Festivalbörse ist als reguläre Seite im Next.js App Router integriert und unter
`https://www.headbang-handwerk.com/boerse` direkt erreichbar. Sie verwendet das
Design der Vereinswebsite (Navigation mit Vereinslogo, Footer, Farb- und
Schrift-Tokens aus `app/globals.css`) und ist bewusst **nicht** in der
Vereinsnavigation, im Menü „Mehr“, im Footer oder in einer Sitemap verlinkt.
Die Seite liefert `noindex, nofollow` als Meta-Robots und zusätzlich als
`X-Robots-Tag`-Header (siehe `next.config.ts`). Der fehlende Menülink und
`noindex` dienen nur der Auffindbarkeit – für einen geschlossenen Testzugang
wäre eine separate Zugriffskontrolle nötig.

## Aufbau im Repository

- `app/boerse/page.tsx` – Seite mit Vereins-Navigation/-Footer und `noindex`-Metadaten.
- `app/boerse/boerse-app.tsx` – Client-Grundgerüst (Börsen-Leiste, Inhalt, Dialog, Toast).
- `app/boerse/board.ts` – UI-Logik, portiert aus der Börsenvorlage (`board.mjs`),
  Hash-Navigation (`#start`, `#jobs`, `#auftraege`, `#dienstleister`, `#fachkraefte`,
  `#suche`, `#eintraege`, `#nachrichten`, `#admin`).
- `app/boerse/boerse.css` – Börsenstile im Vereinsdesign, auf `.boerse-app` begrenzt.
- `lib/boerse/firebase-board.ts` – Firebase Authentication (E-Mail/Passwort) und
  Cloud Firestore über das gebündelte `firebase`-Web-SDK.
- `lib/boerse/firebase-config.ts` – öffentliche Web-App-Konfiguration aus
  `NEXT_PUBLIC_FIREBASE_*`-Variablen (siehe `.env.example`).
- `docs/boerse-rules.fragment` – Firestore-Regelfragment der Börse.

Es gibt keine Demo-Anmeldung und keine browserlokale Datenhaltung für Konten,
Anzeigen oder Nachrichten. Dienstkontoschlüssel, Admin-Zugangsdaten oder andere
serverseitige Secrets gehören nicht in die Börsenkonfiguration; die
`NEXT_PUBLIC_FIREBASE_*`-Werte sind öffentliche Client-Werte.

## Firebase einrichten

1. Im Vereins-Firebase-Projekt **Authentication → Sign-in method → E-Mail/Passwort**
   aktivieren. Für Tests zuerst ein Testprojekt oder den Emulator verwenden.
   Die Website-Domains unter den autorisierten Domains hinterlegen, soweit sie
   für die Auth-Abläufe benötigt werden.
2. Die öffentlichen Werte der Firebase-Web-App als `NEXT_PUBLIC_FIREBASE_API_KEY`,
   `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` und
   `NEXT_PUBLIC_FIREBASE_APP_ID` setzen (lokal in `.env.local`, im Deployment als
   Vercel-Umgebungsvariablen). Alle Werte müssen zur selben Web-App gehören.
   Cloud Firestore muss mit den zur Umgebung passenden Regeln bereitstehen.
3. Das Regelfragment `docs/boerse-rules.fragment` innerhalb von
   `match /databases/{database}/documents` in die bestehenden Firestore-Regeln
   des Vereinsprojekts einfügen. Keine Regeln anderer Vereinsmodule ersetzen.
   Die zusammengeführten Regeln samt vorhandener rekursiver/Wildcard-Matches
   testen: Firestore erlaubt eine Aktion, sobald irgendeine passende
   Allow-Regel sie gestattet – ein vorhandener offener Match kann restriktive
   Börsenregeln aushebeln. In dem Fall die Änderung im gemeinsamen Regelwerk
   klären oder eine getrennte Firestore-Datenbank mit denselben
   Firebase-Auth-Konten und eigenen Regeln nutzen. Keine produktive
   Inbetriebnahme mit offenen Regeln.
4. Zum Testen registrieren und E-Mail bestätigen. Danach **Konto vervollständigen**
   wählen. Bestehende Firebase-Konten melden sich mit ihrem Passwort an und legen
   anschließend ihr Börsenprofil an.
5. Organisation freigeben: Ein berechtigter Vereinsadministrator legt in Firestore
   das Dokument `boerseApprovals/{Firebase-UID}` mit dem String-Feld `role` und dem
   Wert `Festivalveranstalter` oder `Unternehmen` an. Der Wert muss dem Kontotyp
   entsprechen.
6. Einem Vereinsadmin Rechte zuweisen: In Firestore `boerseAdmins/{Firebase-UID}`
   mit dem Boolean-Feld `enabled: true` anlegen. Diese Berechtigungen sind im
   Browser nicht änderbar. Bestätigungsmails lokalisiert Firebase über die Web-App.

Die Börse bietet öffentliche Jobs, Aufträge und Dienstleister, geschützte
Fachkräfteprofile sowie ein Postfach zwischen den beteiligten Konten. Profile
enthalten keine Felder für private Anschrift, Telefonnummer oder E-Mail-Adresse.
Nachrichtentexte bleiben im Börsenpostfach. Der Versand von E-Mails ist auf
Firebase-Anmeldevorgänge beschränkt. Eine Organisationsfreigabe erfolgt in der
Firebase-Konsole. Die Adminansicht moderiert Einträge und Meldungen.
Konto-Löschung und automatischer Ablauf von Angebotsfristen sind in dieser
Ausbaustufe offen. Die Abfragen sind je Liste auf 100 Datensätze begrenzt.

## Abnahme vor dem Deployment

Zuerst im Emulator oder einem separaten Testprojekt testen. Regeln und Anwendung
erst abgestimmt ins richtige Firebase-/Vercel-Vereinsprojekt einspielen.

- `/boerse` direkt aufrufen (auch mit angehängtem `/` und als Direktaufruf ohne
  Vorgängerseite). Vereinsnavigation, „Mehr“, Footer, Startseite und Sitemap auf
  fehlende Börsenlinks prüfen.
- Anmeldung, Registrierung, Verifizierung, Abmeldung und Passwort-Reset mit
  Testkonten prüfen. Unbestätigte Konten dürfen keine Börseneinträge und
  Nachrichten schreiben.
- Mit einem freigegebenen Unternehmen einen Ausbildungsplatz veröffentlichen.
  Bewerben als Privatperson, Eingang im Unternehmenskonto und Antwort prüfen.
  Als Veranstalter Auftrag anlegen, als Unternehmen darauf ein Angebot abgeben.
- Fachkräfteprofil als Privatperson zunächst ausblenden, anschließend freigeben.
  Ein anonymes, ein gewöhnliches und ein freigegebenes Organisationskonto
  verwenden. Nur Eigentümer, freigegebene Organisationen und die Moderation
  dürfen das veröffentlichte Profil lesen.
- Mit einer dritten UID fremde Entwürfe sowie fremde Nachrichten und Antworten
  direkt in Firestore lesen, ändern und löschen. Die Aktionen müssen abgewiesen
  werden. Das Gleiche gilt für selbst zugewiesene Adminrechte und
  Organisationsfreigaben, Anzeigen für fremde UIDs und das Reaktivieren eines
  moderierten Eintrags durch dessen Eigentümer.
- Prüfen, dass eine Firma ohne Freigabe ihren Entwurf speichern kann, aber keine
  Anzeige aktiv schaltet. Bei freigegebenen Firmen sind Stellenanzeigen auf
  Ausbildung begrenzt. Festivalveranstalter können alle vier Jobarten einstellen.
- Moderation, Meldung, Archivierung, Suchfilter und mobile Ansicht prüfen.
  Abschließend den bestehenden Vereins-Build (`npm run build`) und die
  vorhandenen Tests (`npm test`) ausführen.
