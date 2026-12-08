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
- `lib/boerse/jobs.ts` – Beschäftigungsarten (inkl. Praktikumsart),
  Arbeitszeitmodelle, Vergütungsangaben und die Pflichtfeldprüfung beim
  Veröffentlichen.
- `lib/boerse/delete-account.ts` – Hilfsfunktionen der Kontolöschung
  (frische Anmeldung).
- `app/api/boerse/delete-account/route.ts` – serverseitiger Endpunkt der
  Börsenkonto-Löschung (Firebase Admin SDK, UID nur aus dem verifizierten
  ID-Token).
- `lib/boerse/firebase-config.ts` – öffentliche Web-App-Konfiguration aus
  `NEXT_PUBLIC_FIREBASE_*`-Variablen (siehe `.env.example`).
- `docs/boerse-rules.fragment` – Firestore-Regelfragment der Börse.
- `docs/boerse-storage-rules.fragment` – Storage-Regelfragment für Logos und
  Profilbilder.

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
   Vercel-Umgebungsvariablen). Für Logo-/Profilbild-Uploads zusätzlich
   `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (ohne Wert sind Bild-Uploads
   deaktiviert). Alle Werte müssen zur selben Web-App gehören. Für die
   Kontolöschung müssen außerdem die serverseitigen `FIREBASE_*`-Admin-Werte
   (Dienstkonto) auf **dasselbe** Projekt zeigen wie die
   `NEXT_PUBLIC_FIREBASE_*`-Werte der Umgebung.
   Cloud Firestore muss mit den zur Umgebung passenden Regeln bereitstehen.
3. Das Regelfragment `docs/boerse-rules.fragment` innerhalb von
   `match /databases/{database}/documents` in die bestehenden Firestore-Regeln
   des Vereinsprojekts einfügen; das Fragment
   `docs/boerse-storage-rules.fragment` entsprechend in die Storage-Regeln
   (`match /b/{bucket}/o`). Keine Regeln anderer Vereinsmodule ersetzen.
   Die zusammengeführten Regeln samt vorhandener rekursiver/Wildcard-Matches
   testen: Firestore erlaubt eine Aktion, sobald irgendeine passende
   Allow-Regel sie gestattet – ein vorhandener offener Match kann restriktive
   Börsenregeln aushebeln. In dem Fall die Änderung im gemeinsamen Regelwerk
   klären oder eine getrennte Firestore-Datenbank mit denselben
   Firebase-Auth-Konten und eigenen Regeln nutzen. Keine produktive
   Inbetriebnahme mit offenen Regeln.
4. Zum Testen registrieren und E-Mail bestätigen. Danach **Konto vervollständigen**
   wählen. Bestehende Firebase-Konten melden sich mit ihrem Passwort an und legen
   anschließend ihr Börsenprofil an. Nach bestätigter E-Mail-Adresse und
   vollständigen Pflichtangaben ist das Profil sofort nutzbar – **eine manuelle
   Vereinsfreigabe gibt es nicht mehr** (auch nicht für bereits registrierte
   Konten; vorhandene `boerseApprovals`-Dokumente werden nicht mehr
   ausgewertet).
5. Einem Vereinsadmin Rechte zuweisen: In Firestore `boerseAdmins/{Firebase-UID}`
   mit dem Boolean-Feld `enabled: true` anlegen. Diese Berechtigungen sind im
   Browser nicht änderbar. Bestätigungsmails lokalisiert Firebase über die Web-App.

Die Börse bietet öffentliche Jobs, Aufträge und Dienstleister, geschützte
Fachkräfteprofile sowie ein Postfach zwischen den beteiligten Konten. Profile
enthalten keine Felder für private Anschrift oder Telefonnummer; eine
E-Mail-Kontaktadresse je Eintrag ist freiwillig und zugriffsbeschränkt.
Nachrichtentexte bleiben im Börsenpostfach. Der Versand von E-Mails ist auf
Firebase-Anmeldevorgänge beschränkt. Die Adminansicht moderiert Einträge und
Meldungen. Der automatische Ablauf von Angebotsfristen ist in dieser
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

Zusätzlich können Privatpersonen unter „Konto“ ein **freiwilliges Profilbild**
hochladen (Vorschau, „Bild ändern“ über die Dateiauswahl, „Profilbild
entfernen“). Das Bild liegt unter `boerse/avatars/{uid}` im Firebase Storage
und bleibt standardmäßig privat: Es erscheint nur in Einträgen, für die es
über „Profilbild in diesem Eintrag anzeigen“ ausdrücklich mitfreigegeben wurde
(Feld `photo` im Eintrag); die Editor-Vorschau zeigt, ob es sichtbar sein
wird. Gelesen wird über das SDK (`getBlob`) gemäß Storage-Regeln – nicht über
frei abrufbare Download-URLs. Ohne Bild ist das Konto vollständig nutzbar.

## Organisationsprofil (Unternehmen und Veranstalter)

Organisationen pflegen unter „Konto“ getrennte Felder für den **Namen der
Organisation** (Pflicht) und die **Rechtsform** (freiwillig; Auswahl u. a.
Einzelunternehmen, GbR, GmbH, UG (haftungsbeschränkt), GmbH & Co. KG, AG,
e. V. sowie „Sonstige“ mit eigener Bezeichnung). Der Anzeigename wird daraus
zusammengesetzt; die Rechtsform wird nur ergänzt, wenn sie nicht bereits im
Organisationsnamen steht. Ein **freiwilliges Logo** (`boerse/logos/{uid}`,
öffentlich lesbar) erscheint mit dem Organisationsnamen im Konto und in den
Detailansichten der zugehörigen Einträge; ohne Logo bleibt der Name sichtbar.
Änderungen an Name, Rechtsform oder Logo verändern keine Rollen oder Rechte.

## Börsenkonto löschen

Unter „Mein Konto“ gibt es für Privatpersonen, Unternehmen und Veranstalter
den Button **„Konto löschen“**. Der Bestätigungsdialog („Abbrechen“ /
„Konto endgültig löschen“) nennt den Umfang: Börsenprofil inkl. Logo bzw.
Profilbild, sämtliche eigenen Einträge (Entwürfe, aktive und archivierte)
samt hinterlegter Kontaktadressen sowie die Börsen-Anmeldung. Da Firebase
Authentication in diesem Projekt ausschließlich von der Börse genutzt wird
(reines Börsenkonto), wird der Auth-Nutzer nach erfolgreicher Bereinigung
mitgelöscht.

Die Löschung läuft über den Endpunkt `POST /api/boerse/delete-account`:
Firebase-ID-Token wird verifiziert (inkl. Sperrprüfung), eine frische
Anmeldung (höchstens fünf Minuten alte `auth_time`, hergestellt über die
Passworteingabe im Dialog) ist Pflicht, und die UID stammt ausschließlich aus
dem Token. Der Endpunkt setzt zuerst die `deleting`-Markierung (die
Firestore-Regeln sperren damit neue Einträge und Kontoänderungen), markiert
verknüpfte Unterhaltungen mit „Eintrag gelöscht“, löscht Einträge,
Kontaktadressen, Bilder, `boerseApprovals`/`boerseAdmins`-Dokumente und das
Kontoprofil – alle Schritte sind idempotent, ein Teilfehler ist durch erneutes
Ausführen behebbar. Unterhaltungen, Antworten und Meldungen anderer Konten
bleiben unberührt. Erst nach vollständiger Bereinigung meldet der Endpunkt
Erfolg; der Client beendet die Börsensitzung und kehrt zur Startansicht von
`/boerse` zurück.

## Keine manuelle Vereinsfreigabe

Privatpersonen, Unternehmen und Veranstalter können ihr Börsenprofil nach
bestätigter E-Mail-Adresse und vollständigen Pflichtangaben sofort nutzen –
auch bereits registrierte Konten mit früher „ausstehender Freigabe“ melden
sich einfach an. `boerseApprovals` wird in Oberfläche, Backend und
Firestore-Regeln nicht mehr ausgewertet; Veröffentlichung und Kontakt hängen
nur noch an der Rolle. Rollen und Adminstatus bleiben im Browser unveränderbar,
Pflichtfelder, freiwillige Sichtbarkeiten und die Moderation gemeldeter
Inhalte bestehen fort.

## Kontakt aufnehmen und freiwillige E-Mail-Adresse

Auf passenden aktiven Einträgen gibt es die Aktion **„Kontakt aufnehmen“**;
Standardweg ist das Börsenpostfach (`boerseThreads`). Jede Unterhaltung trägt
den Titel des Eintrags als Bezug und erlaubt Antworten in beide Richtungen.
Kontaktwege: Privatpersonen → Stellen; Veranstalter → Dienstleister und
Fachkräfteprofile; Unternehmen → Aufträge und Fachkräfteprofile (jeweils
rollenbasiert, ohne manuelle Kontofreigabe).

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

- Beschäftigungsarten im Formular: **Festanstellung (unbefristet)**,
  **Befristete Beschäftigung**, **Praktikum** und **Ausbildung**. Bei
  „Praktikum“ erscheint das Unterfeld **Praktikumsart** (Pflichtpraktikum oder
  Freiwilliges Praktikum). Dieselben Arten gelten beim Erstellen, Bearbeiten,
  Anzeigen und Filtern; ältere Werte („Festanstellung“, „Pflichtpraktikum“,
  „Freiwilliges Praktikum“, „Projektbezogene Anstellung“) bleiben angezeigt
  und werden beim Bearbeiten, soweit eindeutig, automatisch abgebildet.
- Arbeitszeitmodelle: Vollzeit, Teilzeit, Vollzeit oder Teilzeit.
- **Gesuchte Qualifikation** (freiwillig): „Fachkraft“, „Quereinstieg möglich“
  oder „Keine bestimmte Qualifikation erforderlich“. Den konkreten Beruf oder
  Abschluss (z. B. „Abgeschlossene Ausbildung als Elektroniker/in für Energie-
  und Gebäudetechnik“) beschreibt das Feld **Voraussetzungen**, das für alle
  Beschäftigungsarten zur Verfügung steht. Die Angabe erscheint in der
  Detailansicht und ist unter „Festivaljobs“ filterbar; Anzeigen ohne diese
  Angabe bleiben gültig. Stellenangebote von Unternehmen und Veranstaltern
  erscheinen unter „Festivaljobs“; der Bereich „Fachkräfte“ bleibt den
  Stellengesuchen von Privatpersonen vorbehalten.
- Bruttovergütung als Betrag oder Spanne mit Einheit (€ pro Stunde/Monat/Jahr);
  bei Ausbildung heißt das Feld „Ausbildungsvergütung“ und die
  ausbildungsspezifischen Felder (Ausbildungsberuf, Voraussetzungen) werden
  eingeblendet. „Unvergütet“ ist nur bei Praktika mit Angabe der Ausnahme
  wählbar; ein Hinweis stellt klar, dass der Arbeitgeber bzw. Veranstalter die
  Voraussetzungen prüft.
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
- Mit einem Unternehmenskonto (neu registriert, ohne `boerseApprovals`-Dokument)
  direkt nach E-Mail-Bestätigung und Profilerstellung einen Ausbildungsplatz
  veröffentlichen. Auch ein bestehendes Konto mit früher „ausstehender
  Freigabe“ meldet sich an und kann sofort veröffentlichen.
  Bewerben als Privatperson, Eingang im Unternehmenskonto und Antwort prüfen.
  Als Veranstalter Auftrag anlegen, als Unternehmen darauf ein Angebot abgeben.
- Fachkräfteprofil als Privatperson zunächst ausblenden, anschließend freigeben.
  Ein anonymes, ein Privat- und ein Organisationskonto verwenden. Nur
  Eigentümer, angemeldete Organisationen und die Moderation dürfen das
  veröffentlichte Profil lesen.
- Mit einer dritten UID fremde Entwürfe sowie fremde Nachrichten und Antworten
  direkt in Firestore lesen, ändern und löschen. Die Aktionen müssen abgewiesen
  werden. Das Gleiche gilt für selbst zugewiesene Adminrechte, Anzeigen für
  fremde UIDs und das Reaktivieren eines moderierten Eintrags durch dessen
  Eigentümer. Die E-Mail-Bestätigung darf keine Adminrechte vergeben und
  keinen Zugriff auf fremde private Daten (fremde `boerseUsers`,
  `boerseEntryContacts`, Profilbilder) eröffnen.
- Beschäftigungsarten direkt in der Vercel-Vorschau prüfen: Im Dropdown unter
  „Stellenanzeige erstellen“ stehen „Festanstellung (unbefristet)“,
  „Befristete Beschäftigung“, „Praktikum“ und „Ausbildung“; bei „Praktikum“
  erscheint das Unterfeld mit „Pflichtpraktikum“ und „Freiwilliges Praktikum“,
  bei „Ausbildung“ heißt die Vergütung „Ausbildungsvergütung“ und die
  Ausbildungsfelder erscheinen. Jede Auswahl einmal durchklicken; Bearbeiten,
  Anzeige und Filter nutzen dieselben Arten, ältere Einträge mit Altwerten
  bleiben les- und bearbeitbar. Unternehmen und Veranstalter können alle vier
  Beschäftigungsarten einstellen; Privatpersonen legen weiterhin nur
  Stellengesuche (Fachkräfteprofile) an. Mit einem Unternehmenskonto eine
  Fachkraftstelle als Festanstellung und als befristete Beschäftigung mit
  „Gesuchte Qualifikation: Fachkraft“ speichern und veröffentlichen; der
  Filter „Gesuchte Qualifikation“ unter „Festivaljobs“ zeigt dann nur
  passende Anzeigen, ohne Filter erscheinen auch Anzeigen ohne diese Angabe.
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
- Bilder prüfen (Organisations- und Privatkonto): Logo bzw. Profilbild
  hochladen (Vorschau), ersetzen und entfernen; entfernte oder ersetzte Bilder
  werden nicht weiter angezeigt. Ungültige Formate und Dateien über 2 MB
  werden auch bei direktem Storage-Zugriff abgewiesen; fremde UIDs können
  keine Bilder hochladen oder ersetzen. Das private Profilbild erscheint nur
  in Einträgen mit ausdrücklicher Mitfreigabe und ist für Konten ohne
  Organisationsrolle nicht abrufbar (kein Zugriff über eine frei abrufbare
  URL).
- Kontolöschung prüfen: Ein separates Testkonto mit einem aktiven Eintrag,
  einem Entwurf, einem archivierten Eintrag und einer hinterlegten
  Kontaktadresse löscht sein Konto über „Mein Konto“ → „Konto löschen“
  (Passwortbestätigung). Danach sind Einträge, Kontaktadressen, Bild und
  Kontoprofil entfernt, die Anmeldung ist gelöscht und Unterhaltungen der
  Gegenseite tragen den Hinweis „Eintrag gelöscht“. Außerdem prüfen: ein
  abgebrochener Löschdialog ändert nichts; nach einem simulierten Teilfehler
  (z. B. Netzunterbrechung) gelingt ein erneuter Versuch; ein zweites Konto
  und dessen Einträge bleiben vollständig unberührt.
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
   **Settings → Environment Variables** die Werte der **produktiven**
   Firebase-Web-App für die Umgebung **Production** hinterlegen:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (für Logos/Profilbilder)
   Zusätzlich müssen die serverseitigen `FIREBASE_*`-Admin-Variablen
   (Dienstkonto) der Production-Umgebung auf dasselbe Projekt zeigen –
   sie werden für die Börsenkonto-Löschung genutzt.
   Preview-Werte eines Testprojekts dürfen **nicht** für Production gelten:
   Beim Anlegen die Umgebungen getrennt auswählen (Preview-Werte nur „Preview“,
   Produktionswerte nur „Production“) und vorhandene Variablen darauf prüfen,
   dass kein Testprojekt-Wert mit Geltung „All Environments“ existiert.
4. **Firestore vorbereiten:** Regeln aus `docs/boerse-rules.fragment` und
   `docs/boerse-storage-rules.fragment` im produktiven Firebase-Projekt
   einspielen (siehe „Firebase einrichten“),
   E-Mail/Passwort-Anmeldung aktivieren und `www.headbang-handwerk.com` als
   autorisierte Domain hinterlegen.
5. **Pull Request und Deployment:** Nach der Abnahme einen Pull Request von
   `feature/festivalboerse` auf den Produktions-Branch (`main`) erstellen,
   Review und Checks abwarten und mergen. Vercel deployt den
   Produktions-Branch automatisch auf die Vereinsdomain; anschließend
   `https://www.headbang-handwerk.com/boerse` direkt aufrufen (inkl. Neuladen
   und mobiler Ansicht). Der Merge und die produktive Veröffentlichung sind
   ein bewusst separater Schritt nach der Abnahme.
