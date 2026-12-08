# Festivalbörse (/boerse)

Die Festivalbörse ist als reguläre Route im Next.js App Router integriert und
unter `https://www.headbang-handwerk.com/boerse` direkt erreichbar (kanonischer
Pfad). Sie hat ein **eigenes Layout** (`app/boerse/layout.tsx`) im Vereinsdesign:
Vereinslogo, Farb- und Schrift-Tokens aus `app/globals.css`, aber **ohne**
Vereinsnavigation und Vereinsfooter. Der eigene Börsen-Header enthält
Festivaljobs, Aufträge, Dienstleister, Fachkräfte, die Kontofunktionen und den
Button „Zur Vereinswebsite“ (gleicher Tab, auch mobil sichtbar); ein schlanker
Börsenfooter ersetzt den Vereinsfooter (Rechtstexte werden separat bearbeitet).
Die Börse ist bewusst **nicht** in der Vereinsnavigation, im Menü „Mehr“, im
Footer oder in einer Sitemap verlinkt. Die Seite liefert `noindex, nofollow`
als Meta-Robots und zusätzlich als `X-Robots-Tag`-Header (siehe
`next.config.ts`). Der fehlende Menülink und `noindex` dienen nur der
Auffindbarkeit – für einen geschlossenen Testzugang wäre eine separate
Zugriffskontrolle nötig.

## Aufbau im Repository

- `app/boerse/layout.tsx` – eigenes Layout der Börse (ohne Vereins-Header und
  -Footer, mit Börsenfooter); die Trennung erfolgt im Seitenlayout, nicht per CSS.
- `app/boerse/page.tsx` – Seite mit `noindex`-Metadaten und kanonischer URL.
- `app/boerse/boerse-app.tsx` – Client-Grundgerüst (Börsen-Header mit Logo und
  „Zur Vereinswebsite“, Inhalt, Dialog, Toast).
- `app/boerse/board.ts` – UI-Logik, portiert aus der Börsenvorlage (`board.mjs`),
  Hash-Navigation (`#start`, `#jobs`, `#auftraege`, `#dienstleister`, `#fachkraefte`,
  `#suche`, `#eintraege`, `#nachrichten`, `#admin`).
- `app/boerse/boerse.css` – Börsenstile im Vereinsdesign, auf `.boerse-app`
  bzw. `.boerse-footer` begrenzt.
- `lib/boerse/firebase-board.ts` – Firebase Authentication (E-Mail/Passwort) und
  Cloud Firestore über das gebündelte `firebase`-Web-SDK.
- `lib/boerse/profile.ts` – reine Hilfsfunktionen für Anzeigename,
  Namensfreigabe je Eintrag und Berufserfahrung (getestet in `tests/boerse.test.ts`).
- `lib/boerse/jobs.ts` – Beschäftigungsarten, Arbeitszeitmodelle,
  Vergütungsangaben und die Pflichtfeldprüfung beim Veröffentlichen.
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

Privatpersonen legen beim Vervollständigen ihres Kontos einen **Anzeigenamen**
(Pflicht) fest; Vorname und Nachname sowie erlernter Beruf und das
Berufseinstiegsjahr („Im Beruf seit“) sind freiwillig und später unter „Konto“
bearbeitbar. **Geburtsdatum und Alter werden nirgends erfasst** – weder in
Konten noch in Profilen, Stellengesuchen oder Filtern.

- `boerseUsers/{uid}` ist das geschützte Kontoprofil und nur für den
  Kontoinhaber lesbar. Vor- und Nachname bleiben hier privat.
- Ein freigegebener Fachkräfteeintrag zeigt standardmäßig den **Anzeigenamen**.
  Den vollständigen Namen gibt die Privatperson je Eintrag ausdrücklich über
  die Option „Vollständigen Namen anzeigen“ frei; der Editor zeigt dabei als
  Vorschau, welcher Name erscheint (Feld `fullName` im Eintrag, in Firestore
  gegen die Kontodaten geprüft).
- Erlernter Beruf und Berufseinstiegsjahr werden beim Speichern aus dem Konto
  in die eigenen Fachkräfteeinträge übernommen (dort schreibgeschützt) und bei
  Kontoänderungen in bestehenden Einträgen aktualisiert. Die Berufserfahrung
  wird beim Anzeigen aus dem Einstiegsjahr berechnet und wegen der
  Jahresgenauigkeit als „ca. X Jahre“ ausgewiesen.

Das Freitextfeld heißt „Zu meiner Person“ (vorher „Fähigkeiten und Erfahrung“,
gespeicherte Texte bleiben im Feld `description` erhalten). Profilüberschrift,
Ort oder Region, Gewerk, Einsatzart, Verfügbarkeit und die Freigabe bleiben
nutzbar. Bestehende Anzeigen und Profile bleiben lesbar und bearbeitbar.

## Kontakt aufnehmen und freiwillige E-Mail-Adresse

Auf passenden aktiven Einträgen gibt es die Aktion **„Kontakt aufnehmen“**;
Standardweg ist das Börsenpostfach (`boerseThreads`). Jede Unterhaltung trägt
den Titel des Eintrags als Bezug und erlaubt Antworten in beide Richtungen.
Kontaktwege: Privatpersonen → Stellen; Veranstalter → Dienstleister und
freigegebene Fachkräfteprofile; Unternehmen → Aufträge und freigegebene
Fachkräfteprofile (jeweils mit Organisationsfreigabe).

Zusätzlich kann der Ersteller je Eintrag **„Zusätzlich per E-Mail erreichbar“**
aktivieren (standardmäßig aus) und eine separate Kontaktadresse angeben – die
Firebase-Anmeldeadresse wird nie automatisch übernommen. Die Adresse liegt
getrennt vom Anzeigendokument in `boerseEntryContacts/{entryId}` und ist laut
Firestore-Regeln nur lesbar für den Ersteller, die Moderation und angemeldete
Konten, die den aktiven Eintrag kontaktieren dürfen. Die Eintragsvorschau zeigt
dem Ersteller, wer die Adresse sehen kann. Wird die Option deaktiviert oder der
Eintrag gelöscht, wird das Dokument entfernt und die Adresse ist nicht mehr
abrufbar. Das Postfach funktioniert auch ohne E-Mail-Angabe.

## Stellenanzeigen (Festivaljobs)

Beim **Veröffentlichen** einer Stellenanzeige sind Pflicht: Stellenbezeichnung,
Arbeitgeber bzw. Veranstalter, Tätigkeit, Einsatzort, Beschäftigungsart,
Beginn bzw. Einsatzzeitraum, Arbeitszeitmodell, Vergütungsangabe und
Bewerbungsweg. **Entwürfe dürfen unvollständig gespeichert werden**; geprüft
wird beim (erneuten) Veröffentlichen oder Reaktivieren – client-seitig
(`lib/boerse/jobs.ts`) und in den Firestore-Regeln (`hhJobPublishable`).

- Beschäftigungsarten: Festanstellung, Befristete Beschäftigung, Ausbildung,
  Pflichtpraktikum, Freiwilliges Praktikum. Ältere Arten („Praktikum“,
  „Projektbezogene Anstellung“) bleiben in nicht aktiven Einträgen gültig.
- Arbeitszeitmodelle: Vollzeit, Teilzeit, Vollzeit oder Teilzeit.
- Bruttovergütung als Betrag oder Spanne mit Einheit (€ pro Stunde/Monat/Jahr);
  bei Ausbildung heißt das Feld „Ausbildungsvergütung“. „Unvergütet“ ist nur
  bei Praktika mit Angabe der Ausnahme wählbar; ein Hinweis stellt klar, dass
  der Arbeitgeber bzw. Veranstalter die Voraussetzungen prüft.
- Der Editor zeigt einen Hinweis für diskriminierungsfreie Stellenbezeichnungen
  und Anforderungen. Selbstständige Aufträge bleiben ein eigener Bereich ohne
  diese Stellen-Pflichtfelder.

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

- `/boerse` direkt aufrufen (auch mit angehängtem `/`, als Direktaufruf ohne
  Vorgängerseite, mit Neuladen und in der mobilen Ansicht). Es erscheinen nur
  Börsen-Header und Börsenfooter – kein Vereins-Header, keine Vereinsnavigation,
  kein Vereinsfooter. Der Button „Zur Vereinswebsite“ ist auch mobil erreichbar
  und führt im selben Tab auf `https://www.headbang-handwerk.com/`.
  Vereinsnavigation, „Mehr“, Footer, Startseite und Sitemap auf fehlende
  Börsenlinks prüfen.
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
  Ausbildung begrenzt. Festivalveranstalter können alle fünf Beschäftigungsarten
  einstellen.
- Stellen-Pflichtfelder prüfen: Ein unvollständiger Entwurf lässt sich
  speichern, das Veröffentlichen wird ohne Beginn, Arbeitszeitmodell,
  Vergütungsangabe oder Bewerbungsweg abgewiesen (auch direkt in Firestore).
  „Unvergütet“ nur bei Praktika mit Ausnahme; bei Ausbildung heißt das Feld
  „Ausbildungsvergütung“.
- Kontakt prüfen: Mit separaten Testkonten für Veranstalter, Unternehmen und
  Privatperson über „Kontakt aufnehmen“ Nachrichten senden und in beide
  Richtungen antworten; der Eintragsbezug ist im Postfach sichtbar. Eine
  freiwillige Kontaktadresse in einem Eintrag hinterlegen: Berechtigte Konten
  sehen sie in der Detailansicht, der Ersteller sieht den Sichtbarkeitshinweis.
  Nach dem Deaktivieren ist die Adresse nicht mehr abrufbar. Mit einem
  unberechtigten Konto `boerseEntryContacts/{entryId}` und fremde
  `boerseThreads` direkt in Firestore lesen – beides muss abgewiesen werden.
- Löschen prüfen: Als Ersteller einen aktiven Eintrag, einen Entwurf und einen
  archivierten Eintrag über „Meine Einträge“ endgültig löschen – der Eintrag
  verschwindet sofort aus Liste und Börse, verknüpfte Unterhaltungen bleiben
  mit dem Hinweis „Eintrag gelöscht“ erhalten. Mit einem zweiten Konto das
  Löschen eines fremden Eintrags direkt in Firestore versuchen; der Versuch
  muss abgewiesen werden.
- Privatkonto prüfen: Ein bestehendes Privatkonto meldet sich an, behält Konto
  und Einträge und kann unter „Konto“ Anzeigename, Vorname/Nachname, Beruf und
  „Im Beruf seit“ pflegen. Ein freigegebenes Profil zeigt standardmäßig den
  Anzeigenamen; erst die ausdrückliche Freigabe mit Vorschau zeigt den
  vollständigen Namen. Nirgends (Konto, Eintrag, Filter, Firestore-Dokumente)
  werden Geburtsdatum oder Alter erfasst oder angezeigt; fremde
  `boerseUsers/{uid}` sind nicht lesbar.
- Moderation, Meldung, Archivierung, Suchfilter und mobile Ansicht prüfen.
  Abschließend den bestehenden Vereins-Build (`npm run build`) und die
  vorhandenen Tests (`npm test`) ausführen.

## Produktions-Deployment auf der Vereinsdomain

Ziel ist der Direktaufruf von `https://www.headbang-handwerk.com/boerse` nach
dem Produktions-Deployment. `/boerse` bleibt eine reguläre Route in diesem
Next.js-Projekt; es ist kein separates Vercel-Projekt nötig.

1. **Vorschau abnehmen:** Im Vercel-Preview-Deployment des Branches
   `feature/festivalboerse` den Pfad `/boerse` direkt aufrufen – inklusive
   Neuladen (auch auf Unterseiten-Hashes wie `#jobs`) und mobiler Ansicht.
2. **Produktions-Branch prüfen:** In Vercel unter **Settings → Git →
   Production Branch** nachsehen, welcher Branch die Vereinsdomain bedient
   (standardmäßig `main`). Nur dieser Branch erreicht
   `www.headbang-handwerk.com`.
3. **Umgebungsvariablen für Production setzen:** In Vercel unter
   **Settings → Environment Variables** die vier Werte der **produktiven**
   Firebase-Web-App für die Umgebung **Production** hinterlegen:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   Preview-Werte eines Testprojekts dürfen **nicht** für Production gelten:
   Beim Anlegen die Umgebungen getrennt auswählen (Preview-Werte nur „Preview“,
   Produktionswerte nur „Production“) und vorhandene Variablen darauf prüfen,
   dass kein Testprojekt-Wert mit Geltung „All Environments“ existiert.
4. **Firestore vorbereiten:** Regeln aus `docs/boerse-rules.fragment` im
   produktiven Firebase-Projekt einspielen (siehe „Firebase einrichten“),
   E-Mail/Passwort-Anmeldung aktivieren und `www.headbang-handwerk.com` als
   autorisierte Domain hinterlegen.
5. **Pull Request und Deployment:** Nach der Abnahme einen Pull Request von
   `feature/festivalboerse` auf den Produktions-Branch (`main`) erstellen,
   Review und Checks abwarten und mergen. Vercel deployt den
   Produktions-Branch automatisch auf die Vereinsdomain; anschließend
   `https://www.headbang-handwerk.com/boerse` direkt aufrufen (inkl. Neuladen
   und mobiler Ansicht). Der Merge und die produktive Veröffentlichung sind
   ein bewusst separater Schritt nach der Abnahme.
