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
- `lib/boerse/profile.ts` – reine Hilfsfunktionen für Anzeigename, Alter in
  vollendeten Jahren, Berufserfahrung und das abgeleitete öffentliche Profil
  (getestet in `tests/boerse.test.ts`).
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

## Privatkonten und Fachkräfteeinträge

Privatpersonen hinterlegen beim Vervollständigen ihres Kontos Vorname,
Nachname und Geburtsdatum (Pflicht) sowie optional den erlernten Beruf und das
Berufseinstiegsjahr („Im Beruf seit“). Die Angaben sind später unter „Konto“
bearbeitbar; bestehende Privatkonten behalten Konto und Einträge und tragen die
neuen Angaben dort nach. Der Anzeigename wird aus Vor- und Nachname abgeleitet
und beim Speichern des Kontos in die eigenen Einträge übernommen.

- `boerseUsers/{uid}` ist das geschützte Kontoprofil und nur für den
  Kontoinhaber lesbar. **Nur hier** liegt das Geburtsdatum; es wird weder in
  Börseneinträge kopiert noch an deren Betrachter ausgeliefert.
- `boerseProfiles/{uid}` enthält die abgeleiteten Angaben, die über
  freigegebene Fachkräfteeinträge sichtbar sind: Vorname, Nachname, Alter in
  vollendeten Jahren, erlernter Beruf und Berufseinstiegsjahr. Lesbar sind sie
  für den Kontoinhaber, freigegebene Organisationen und die Moderation;
  schreiben darf nur der Kontoinhaber, und die Werte müssen zum Kontoprofil
  passen. Das Alter wird vom Client des Kontoinhabers aktualisiert (beim
  Speichern des Kontos und bei jedem Öffnen der Börse), damit es nach einem
  Geburtstag aktuell bleibt. Die Berufserfahrung wird beim Anzeigen aus dem
  Einstiegsjahr berechnet und wegen der Jahresgenauigkeit als „ca. X Jahre“
  ausgewiesen.

Im Fachkräfte-Editor und in der Vorschau sind diese Kontoangaben
schreibgeschützt eingeblendet. Das Freitextfeld heißt „Zu meiner Person“
(vorher „Fähigkeiten und Erfahrung“, gespeicherte Texte bleiben im Feld
`description` erhalten). Profilüberschrift, Ort oder Region, Gewerk,
Einsatzart, Verfügbarkeit und die Freigabe bleiben wie gehabt nutzbar.

## Eigene Einträge löschen

Unter „Meine Einträge“ gibt es neben Vorschau, Bearbeiten und Archivieren den
Button „Löschen“ – auch für Entwürfe und archivierte Einträge. Vor dem Löschen
erscheint eine Bestätigung mit dem Titel des Eintrags („Abbrechen“ /
„Endgültig löschen“); Fehler werden direkt im Dialog angezeigt. Löschen darf
laut Firestore-Regel nur der im Eintrag gespeicherte Ersteller. Verknüpfte
Unterhaltungen (Bewerbungen, Angebote, Anfragen in `boerseThreads`) bleiben
erhalten: Der Ersteller markiert sie vor dem Löschen mit `entryDeleted`, im
Postfach beider Seiten erscheint der Hinweis „Eintrag gelöscht“.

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
- Löschen prüfen: Als Ersteller einen aktiven Eintrag, einen Entwurf und einen
  archivierten Eintrag über „Meine Einträge“ endgültig löschen – der Eintrag
  verschwindet sofort aus Liste und Börse, verknüpfte Unterhaltungen bleiben
  mit dem Hinweis „Eintrag gelöscht“ erhalten. Mit einem zweiten Konto das
  Löschen eines fremden Eintrags direkt in Firestore versuchen; der Versuch
  muss abgewiesen werden.
- Privatkonto prüfen: Ein bestehendes Privatkonto (nur Anzeigename) meldet
  sich an, behält Konto und Einträge und trägt unter „Konto“ Vorname, Nachname
  und Geburtsdatum nach; Beruf und „Im Beruf seit“ bleiben optional. Alter vor
  und nach dem Geburtstag kontrollieren (Geburtsdatum um den heutigen Tag herum
  wählen). Mit einem freigegebenen Organisationskonto prüfen, dass im
  freigegebenen Fachkräfteeintrag nur Name, Alter, Beruf und „ca. X Jahre“
  Berufserfahrung erscheinen und weder `boerseUsers/{uid}` fremder Konten noch
  ein Geburtsdatum in `boerseProfiles/{uid}` oder im Eintrag lesbar sind.
- Moderation, Meldung, Archivierung, Suchfilter und mobile Ansicht prüfen.
  Abschließend den bestehenden Vereins-Build (`npm run build`) und die
  vorhandenen Tests (`npm test`) ausführen.
