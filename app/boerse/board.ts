// UI-Logik der Festivalbörse, portiert aus der Börsenvorlage (board.mjs).
// Die Logik ist bewusst nah an der Vorlage gehalten, damit das Verhalten zu den
// Firestore-Regeln (boerse-rules.fragment) passt. Alle DOM-Zugriffe sind auf
// das übergebene Wurzelelement begrenzt, damit Navigation und Footer der
// Vereinswebsite unberührt bleiben.
import type { User } from 'firebase/auth';
import * as db from '@/lib/boerse/firebase-board';
import {
  composePayText,
  employmentTypeMatchesFilter,
  employmentTypes,
  internshipKindFromLegacyType,
  internshipKinds,
  normalizeEmploymentType,
  payFieldLabel,
  payUnits,
  qualificationLevels,
  qualificationMatchesFilter,
  unpaidHint,
  validateJobPublication,
  workTimeModels,
} from '@/lib/boerse/jobs';
import {
  canDeleteEntry,
  entryDisplayName,
  experienceLabel,
  experienceYears,
  legalForms,
  normalizePrivateProfile,
  validateOrgProfile,
  validatePrivateProfile,
} from '@/lib/boerse/profile';
import type { BoerseAccount, BoerseEntry, BoerseReport, BoerseSection, BoerseThread } from '@/lib/boerse/types';

type FormValues = Record<string, string>;
type SubmitHandler = (form: FormValues, formEl: HTMLFormElement) => void | Promise<void>;

const sections: Record<BoerseSection, [string, string, string]> = {
  jobs: ['Festivaljobs', 'Finde Festanstellungen, befristete Stellen, Ausbildungsplätze und Praktika.', 'Stellenanzeige'],
  auftraege: ['Aufträge', 'Finde ausgeschriebene Arbeiten rund ums Festival.', 'Auftrag'],
  dienstleister: ['Dienstleister', 'Finde Unternehmen für Technik, Aufbau und Infrastruktur.', 'Dienstleistung'],
  fachkraefte: ['Fachkräfte', 'Finde Menschen mit den passenden Fähigkeiten für dein Team.', 'Fachkräfteprofil'],
};
const icons: Record<BoerseSection, string> = {
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c5 4 13 4 18 0"/>',
  auftraege: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6m-6 5h6"/>',
  dienstleister: '<path d="M3 21V8l8 4V8l7 4V3h3v18zM7 16h1m4 0h1m4 0h1"/>',
  fachkraefte: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
};
const jobs = [...employmentTypes];
const personalTypes = [...employmentTypes, 'Suche Ausbildungsplatz'];
const trades = ['Elektrotechnik', 'Bühnenbau', 'Veranstaltungstechnik', 'Logistik', 'Sanitär', 'Gastronomie', 'Sonstiges'];
const roles = ['Festivalveranstalter', 'Unternehmen', 'Privatperson'];
const permissions: Record<string, BoerseSection[]> = {
  Festivalveranstalter: ['jobs', 'auftraege'],
  Unternehmen: ['jobs', 'dienstleister'],
  Privatperson: ['fachkraefte'],
  Vereinsadmin: [],
};

const escape = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function firebaseErrorCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
}

function errorLabel(error: unknown): string {
  const labels: Record<string, string> = {
    'auth/invalid-email': 'Bitte gib eine gültige E-Mail-Adresse ein.',
    'auth/invalid-credential': 'E-Mail-Adresse oder Passwort ist ungültig.',
    'auth/weak-password': 'Das Passwort ist zu schwach.',
    'auth/email-already-in-use': 'Für diese E-Mail-Adresse gibt es bereits ein Konto.',
    'auth/too-many-requests': 'Bitte versuche es später erneut.',
    'auth/operation-not-allowed': 'E-Mail/Passwort ist für diese Firebase-Web-App noch nicht aktiviert.',
    'permission-denied': 'Für diese Aktion fehlt die Freigabe. Prüfe dein Konto und die Börsen-Berechtigungen.',
    unavailable: 'Die Datenbank ist gerade nicht erreichbar.',
  };
  const code = firebaseErrorCode(error);
  if (labels[code]) return labels[code];
  // Eigene, bereits verständliche Fehlertexte (ohne Firebase-Code) unverändert
  // anzeigen; unbekannte Firebase-Fehler mit ihrem Code benennen.
  if (!code && error instanceof Error && error.message) return error.message;
  return 'Die Aktion konnte nicht abgeschlossen werden.' + (code ? ' (Fehlercode: ' + code + ')' : '');
}

export function createBoerseBoard(root: HTMLElement): () => void {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T | null;

  let account: BoerseAccount | null = null;
  let authUser: User | null = null;
  let entries: BoerseEntry[] = [];
  let messages: BoerseThread[] = [];
  let reports: BoerseReport[] = [];
  // Fehlgeschlagene Zusatzabfragen: Sie blenden das Konto nicht aus, sondern
  // erscheinen dort, wo die betroffenen Daten fehlen.
  let entryFailures: db.BoerseLoadFailure[] = [];
  let messagesFailedCode: string | null = null;
  let reportsFailedCode: string | null = null;
  // Fehlercode, wenn das eigene Profil nicht geladen werden konnte. Solange er
  // gesetzt ist, bleibt die Kontotyp-Auswahl gesperrt, damit ein vorhandenes
  // Profil (mit unveränderlicher Rolle) nicht versehentlich überschrieben wird.
  let accountFailedCode: string | null = null;
  // Ungelesene Unterhaltungen (live per Firestore-Snapshot) für die Glocke am
  // „Nachrichten“-Link; markedRead verhindert doppelte Lesebestätigungen.
  let unreadIds: string[] = [];
  let unreadWatcher: (() => void) | null = null;
  let markedRead = '';
  let revision = 0;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let query = { text: '', place: '', trade: '', type: '', start: '', sector: '', qualification: '' };

  const records = () => entries;

  async function sync(user: User | null = authUser) {
    const context = ++revision;
    authUser = user;
    account = null;
    entries = [];
    messages = [];
    reports = [];
    entryFailures = [];
    messagesFailedCode = null;
    reportsFailedCode = null;
    accountFailedCode = null;
    unreadWatcher?.();
    unreadWatcher = null;
    unreadIds = [];
    markedRead = '';
    render();
    if (!db.configured) return;
    // Konto zuerst und getrennt laden: Kann das eigene Profil gelesen werden,
    // zeigt die Oberfläche „Mein Konto“ – auch wenn eine weitere
    // Börsenabfrage (Einträge, Nachrichten, Meldungen) fehlschlägt. Eine
    // erneute Profilanlage wird dann nicht angeboten.
    let next: BoerseAccount | null = null;
    try {
      next = await db.getAccount(user);
    } catch (error) {
      if (context === revision) {
        accountFailedCode = firebaseErrorCode(error) || 'unknown';
        notify(errorLabel(error));
        render();
      }
      return;
    }
    if (context !== revision) return;
    account = next;
    // Glocke live halten: Snapshots melden neue eingehende Nachrichten und
    // Lesebestätigungen ohne Neuladen; bei offenem Postfach wird nachgeladen.
    unreadWatcher = db.watchUnread(next, (ids) => {
      if (context !== revision) return;
      const added = ids.some((id) => !unreadIds.includes(id));
      unreadIds = ids;
      render();
      if (added && current() === 'nachrichten') void reloadMessages(context);
    });
    render();
    const result = await db.listEntries(next);
    if (context !== revision) return;
    entries = result.entries;
    entryFailures = result.failures;
    render();
    if (!next) return;
    let conversations: BoerseThread[] = [];
    let failedMessages: string | null = null;
    try {
      conversations = await db.listMessages(next);
    } catch (error) {
      failedMessages = firebaseErrorCode(error) || 'unknown';
    }
    let newReports: BoerseReport[] = [];
    let failedReports: string | null = null;
    if (next.role === 'Vereinsadmin') {
      try {
        newReports = await db.listReports();
      } catch (error) {
        failedReports = firebaseErrorCode(error) || 'unknown';
      }
    }
    if (context !== revision) return;
    messages = conversations;
    messagesFailedCode = failedMessages;
    reports = newReports;
    reportsFailedCode = failedReports;
    render();
  }

  // Rollenbasierte Sichtbarkeit (ohne manuelle Vereinsfreigabe):
  // Fachkräfteprofile sehen Organisationen und die Moderation.
  const orgRole = () => Boolean(account && ['Festivalveranstalter', 'Unternehmen'].includes(account.role));
  const allActive = () =>
    records().filter(
      (item) =>
        item.state === 'Aktiv' &&
        (item.section !== 'fachkraefte' ||
          item.demo ||
          item.owner === account?.id ||
          orgRole() ||
          account?.role === 'Vereinsadmin')
    );
  const data = (name: string, value: string) => ' data-' + name + '="' + escape(value) + '"';
  // Fehleranzeige am betroffenen Inhalt: Das Konto und die übrigen Bereiche
  // bleiben nutzbar; angezeigt werden nur eine kurze Erklärung und der
  // Firebase-Fehlercode der gescheiterten Abfrage.
  const failurePanel = (text: string, code: string) =>
    '<div class="panel">' + escape(text) + ' (Fehlercode: ' + escape(code) + ')</div>';
  const entryFailure = (scope: string) => entryFailures.find((failure) => failure.scope === scope);
  function sectionFailurePanel(view: string) {
    const scopes = view === 'suche' ? Object.keys(sections) : [view];
    const failure = entryFailures.find((item) => item.scope && scopes.includes(item.scope));
    return failure
      ? failurePanel('Die Einträge dieses Bereichs konnten nicht geladen werden. Dein Konto ist davon nicht betroffen.', failure.code)
      : '';
  }
  const button = (text: string, action: string, value = '', style = 'light') =>
    '<button type="button" class="btn ' + style + '"' + data('action', action) + data('value', value) + '>' + escape(text) + '</button>';
  const option = (text: string, val = text, selected = '') =>
    '<option value="' + escape(val) + '"' + (selected === val ? ' selected' : '') + '>' + escape(text) + '</option>';
  const options = (items: string[], selected: string) => items.map((name) => option(name, name, selected)).join('');
  const field = (label: string, key: string, value = '', type = 'text', required = false) =>
    '<label>' + escape(label) + '<input name="' + key + '" type="' + type + '" value="' + escape(value) + '"' +
    (required ? ' required' : '') + (type === 'text' ? ' maxlength="140"' : '') + '></label>';
  const select = (label: string, key: string, items: string[], value = '', placeholder = 'Bitte auswählen', required = false) =>
    '<label>' + escape(label) + '<select name="' + key + '"' + (required ? ' required' : '') + '>' +
    option(placeholder, '', value) + options(items, value) + '</select></label>';
  const area = (label: string, key: string, value = '', limit = 1600) =>
    '<label>' + escape(label) + '<textarea required name="' + key + '" maxlength="' + limit + '">' + escape(value) + '</textarea></label>';
  const submit = (text: string) => '<button class="btn" type="submit">' + escape(text) + '</button>';
  const icon = (key: BoerseSection) =>
    '<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24">' + icons[key] + '</svg></span>';
  const current = () => location.hash.slice(1).split('?')[0] || 'start';

  function notify(message: string) {
    const toast = $('#boerse-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 3200);
  }

  function modal(title: string, content: string, onSubmit?: SubmitHandler) {
    const dialog = $<HTMLDialogElement>('#boerse-dialog');
    if (!dialog) return;
    $('#boerse-modal-title')!.textContent = title;
    $('#boerse-modal-content')!.innerHTML = content;
    if (!dialog.open) dialog.showModal();
    const form = $<HTMLFormElement>('#boerse-modal-content form');
    if (form && onSubmit)
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const button = form.querySelector<HTMLButtonElement>('[type=submit]');
        void (async () => {
          if (button?.disabled) return;
          if (button) button.disabled = true;
          const note = formError(form);
          note.hidden = true;
          note.textContent = '';
          try {
            await onSubmit(Object.fromEntries(new FormData(form)) as FormValues, form);
          } catch (error) {
            // Fehler erscheinen direkt im Formular statt nur als Toast.
            note.textContent = errorLabel(error);
            note.hidden = false;
          } finally {
            if (button) button.disabled = false;
          }
        })();
      });
  }

  // Gemeinsame Fehlerzeile eines Modal-Formulars, direkt vor dem Absenden-
  // Button; vorhandene eigene Fehlerelemente der Formulare bleiben unberührt.
  function formError(form: HTMLFormElement): HTMLElement {
    let note = form.querySelector<HTMLElement>('[data-form-error]');
    if (!note) {
      note = document.createElement('p');
      note.className = 'form-error';
      note.setAttribute('data-form-error', '');
      note.hidden = true;
      const submitButton = form.querySelector('[type=submit]');
      if (submitButton) submitButton.before(note);
      else form.append(note);
    }
    return note;
  }

  function close() {
    const dialog = $<HTMLDialogElement>('#boerse-dialog');
    if (dialog?.open) dialog.close();
  }

  function intro(title: string, description: string) {
    return (
      '<div class="intro"><a class="eyebrow line" href="#start">Festivalbörse</a><h1>' + escape(title) + '</h1><p>' +
      escape(description) + '</p></div>'
    );
  }

  const yearOptions = () => {
    const year = new Date().getFullYear();
    return Array.from({ length: 81 }, (_, index) => String(year - index));
  };

  // Formularfelder des Privatkontos (Konto vervollständigen und bearbeiten).
  // Bewusst ohne Geburtsdatum oder Alter; Vor- und Nachname bleiben privat.
  function privateFields(initial: Partial<BoerseAccount> = {}) {
    return (
      field('Anzeigename', 'name', initial.name, 'text', true) +
      '<div class="two">' +
      field('Vorname', 'firstName', initial.firstName) +
      field('Nachname', 'lastName', initial.lastName) +
      '</div>' +
      '<p class="note">Vor- und Nachname bleiben privat in deinem Konto. In freigegebenen Einträgen erscheint standardmäßig dein Anzeigename; den vollständigen Namen gibst du je Eintrag ausdrücklich frei.</p>' +
      '<div class="two">' +
      field('Erlernter Beruf', 'profession', initial.profession) +
      select('Im Beruf seit', 'professionSince', yearOptions(), initial.professionSince || '', 'Jahr auswählen') +
      '</div>' +
      '<p class="note">Erlernter Beruf und Berufserfahrung sind freiwillig und erscheinen in deinen Fachkräfteeinträgen.</p>'
    );
  }

  // Kontoangaben, die ein Fachkräfteeintrag anzeigt (aus dem Eintrag selbst).
  function entryFacts(item: BoerseEntry) {
    const experience = experienceYears(item.extra['Im Beruf seit']);
    return (
      (item.extra['Beruf'] ? '<p><strong>Erlernter Beruf</strong> ' + escape(item.extra['Beruf']) + '</p>' : '') +
      (experience != null ? '<p><strong>Berufserfahrung</strong> ' + escape(experienceLabel(experience)) + '</p>' : '')
    );
  }

  function card(item: BoerseEntry) {
    return (
      '<article class="card"><div class="badges"><span class="badge">' + escape(item.type || sections[item.section][0]) +
      '</span>' + (item.demo ? '<span class="badge demo">Beispiel</span>' : '') + '</div><h3>' + escape(item.title) +
      '</h3><p>' + escape(item.name) + ' · ' + escape(item.place) + '</p><p>' + escape(item.trade) + '</p>' +
      button('Details', 'detail', item.id) + '</article>'
    );
  }

  function cards(items: BoerseEntry[]) {
    return items.length
      ? '<div class="cards">' + items.map(card).join('') + '</div>'
      : '<div class="panel">Keine passenden Einträge gefunden.</div>';
  }

  function home() {
    return (
      '<section class="hero"><div class="eyebrow">Headbang Handwerk e.V.</div><h1>Die Börse fürs<br>Festivalhandwerk.</h1><p>Entdecke Jobs und Ausbildungsplätze, vergib Aufträge und finde die passenden Betriebe und Fachkräfte für dein Festival.</p><form class="search" id="search"><input aria-label="Börse durchsuchen" name="text" placeholder="Beruf, Gewerk oder Stichwort"><button class="btn" type="submit">Suchen</button></form></section>' +
      '<section class="section"><div class="section-head"><h2>Was suchst du?</h2></div><div class="categories">' +
      (Object.entries(sections) as [BoerseSection, [string, string, string]][])
        .map(
          ([key, [name, description]]) =>
            '<a class="category" href="#' + key + '">' + icon(key) + '<h3>' + name + '</h3><p>' + description + '</p></a>'
        )
        .join('') +
      '</div></section>' +
      '<section class="section"><div class="section-head"><h2>Festivaljobs entdecken</h2><a class="line" href="#jobs?ausbildung">Ausbildungsplätze ansehen</a></div>' +
      sectionFailurePanel('jobs') +
      cards(allActive().filter((item) => item.section === 'jobs').slice(0, 3)) +
      '</section>'
    );
  }

  function listing(view: string) {
    const all = view === 'suche',
      personal = view === 'fachkraefte';
    const [title, description] = sections[view as BoerseSection] || ['Suchergebnisse', 'Durchsuche alle Bereiche der Festivalbörse.'];
    return (
      intro(title, description) +
      '<section class="section"><form id="filters" class="filters">' +
      field('Stichwort', 'text', query.text) +
      field('Ort oder Region', 'place', query.place) +
      select('Gewerk', 'trade', trades, query.trade, 'Alle Gewerke') +
      (all
        ? select('Bereich', 'sector', Object.keys(sections), query.sector, 'Alle Bereiche').replace(
            />(jobs|auftraege|dienstleister|fachkraefte)<\/option>/g,
            (_, key: BoerseSection) => '>' + sections[key][0] + '</option>'
          )
        : '') +
      (all || view === 'jobs' || personal
        ? select(
            personal ? 'Gesuch' : 'Beschäftigungsart',
            'type',
            personal ? personalTypes : jobs,
            query.type,
            'Alle Arten'
          )
        : '') +
      (view === 'jobs'
        ? select('Gesuchte Qualifikation', 'qualification', [...qualificationLevels], query.qualification, 'Alle Qualifikationen')
        : '') +
      (query.type === 'Ausbildung' || query.type === 'Suche Ausbildungsplatz'
        ? field('Gewünschter Beginn', 'start', query.start, 'month')
        : '') +
      submit('Filtern') +
      '</form><div class="section-head"><p id="count"></p>' +
      button('Eintrag erstellen', 'new', '', 'dark') +
      '</div>' + sectionFailurePanel(view) + '<div id="results"></div></section>'
    );
  }

  function hits(view: string) {
    const norm = (s: unknown) => String(s ?? '').toLocaleLowerCase('de');
    const items = allActive().filter((item) => {
      if (view !== 'suche' && item.section !== view) return false;
      if (query.sector && item.section !== query.sector) return false;
      if (query.type && !employmentTypeMatchesFilter(item.type, query.type)) return false;
      if (query.qualification && !qualificationMatchesFilter(item.extra, query.qualification)) return false;
      if (query.trade && item.trade !== query.trade) return false;
      if (query.place && !norm(item.place).includes(norm(query.place))) return false;
      if (query.start) {
        const start = item.extra.Beginn || '';
        const [year, month] = query.start.split('-');
        const regionDate = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
          new Date(query.start + '-01T00:00:00Z')
        );
        if (!start.startsWith(query.start) && !start.endsWith('.' + month + '.' + year) && !norm(start).includes(norm(regionDate)))
          return false;
      }
      return norm(
        [item.title, item.name, item.description, item.trade, item.type, item.place, ...Object.values(item.extra)].join(' ')
      ).includes(norm(query.text));
    });
    const count = $('#count');
    if (count) count.textContent = items.length + (items.length === 1 ? ' Eintrag' : ' Einträge');
    const results = $('#results');
    if (results) results.innerHTML = cards(items);
  }

  async function perform(action: () => void | Promise<void>, button?: HTMLButtonElement | null) {
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      await action();
    } catch (error) {
      notify(errorLabel(error));
    } finally {
      if (button) button.disabled = false;
    }
  }

  function login(register = false) {
    if (!db.configured) {
      modal('Firebase einrichten', '<p>Die Firebase-Web-App muss für diese Installation konfiguriert werden.</p>');
      return;
    }
    modal(
      register ? 'Registrieren' : 'Anmelden',
      '<form class="stack">' +
        field('E-Mail-Adresse', 'email', '', 'email', true) +
        '<label>Passwort<input type="password" name="password" required autocomplete="' +
        (register ? 'new-password' : 'current-password') +
        '"></label>' +
        submit(register ? 'Konto erstellen' : 'Anmelden') +
        '<div class="actions">' +
        button(register ? 'Zur Anmeldung' : 'Registrieren', register ? 'login' : 'register') +
        (!register ? button('Passwort vergessen', 'reset') : '') +
        '</div></form>',
      async (form) => {
        if (register) {
          const sent = await db.register(form.email.trim(), form.password);
          notify(sent ? 'Bestätigungslink per E-Mail verschickt.' : 'Konto erstellt. Fordere im Konto einen Bestätigungslink an.');
        } else await db.login(form.email.trim(), form.password);
        close();
      }
    );
  }

  // Organisationsfelder: getrennter Organisationsname und freiwillige
  // Rechtsform; „Sonstige“ erlaubt eine eigene Bezeichnung.
  function orgFields(initial: Partial<BoerseAccount> = {}) {
    const stored = (initial.legalForm || '').trim();
    const isCustom = Boolean(stored) && !legalForms.some((form) => form !== 'Sonstige' && form === stored);
    const selected = stored ? (isCustom ? 'Sonstige' : stored) : '';
    return (
      field('Name der Organisation', 'orgName', initial.orgName || '', 'text', true) +
      select('Rechtsform (freiwillig)', 'legalForm', [...legalForms], selected, 'Keine Angabe') +
      '<div id="legal-custom"' + (selected === 'Sonstige' ? '' : ' hidden') + '>' +
      field('Eigene Bezeichnung der Rechtsform', 'legalFormCustom', isCustom ? stored : '') +
      '</div>' +
      '<p class="note">Die Rechtsform wird in der Anzeige nur ergänzt, wenn sie nicht bereits im Organisationsnamen steht.</p>'
    );
  }

  function orgProfileFromForm(form: FormValues) {
    const choice = (form.legalForm || '').trim();
    const legalForm = choice === 'Sonstige' ? (form.legalFormCustom || '').trim() : choice;
    return { orgName: (form.orgName || '').trim(), ...(legalForm ? { legalForm } : {}) };
  }

  // Freiwilliger Bild-Upload im Konto (Logo bzw. privates Profilbild).
  function imageSection(kind: db.BoerseImageKind) {
    if (!db.storageConfigured) return '';
    const label = kind === 'logo' ? 'Logo' : 'Profilbild';
    return (
      '<div class="stack"><p class="eyebrow">' + label + ' (freiwillig)</p>' +
      '<img id="konto-image" class="boerse-image-preview" alt="' + label + '-Vorschau" hidden>' +
      '<label>' + label + ' auswählen oder ändern (JPG, PNG oder WebP, max. 2 MB)' +
      '<input type="file" name="imageFile" accept="image/jpeg,image/png,image/webp"></label>' +
      '<div class="actions"><button class="btn light" type="button" id="konto-image-remove" hidden>' + label + ' entfernen</button></div>' +
      (kind === 'avatar'
        ? '<p class="note">Dein Profilbild bleibt privat und erscheint nur in Einträgen, für die du es ausdrücklich mitfreigibst.</p>'
        : '<p class="note">Das Logo erscheint mit dem Organisationsnamen in deinem Profil und in den Detailansichten deiner Einträge.</p>') +
      '</div>'
    );
  }

  function bindImageSection(kind: db.BoerseImageKind, active: BoerseAccount) {
    const img = $<HTMLImageElement>('#konto-image');
    const removeBtn = $<HTMLButtonElement>('#konto-image-remove');
    if (!img || !removeBtn) return;
    void db.loadBoerseImage(kind, active.id).then((url) => {
      if (!url) return;
      img.src = url;
      img.hidden = false;
      removeBtn.hidden = false;
    });
    removeBtn.addEventListener('click', () =>
      void perform(async () => {
        await db.removeBoerseImage(kind, active);
        img.hidden = true;
        img.removeAttribute('src');
        removeBtn.hidden = true;
        notify((kind === 'logo' ? 'Logo' : 'Profilbild') + ' entfernt.');
      }, removeBtn)
    );
  }

  async function maybeUploadImage(kind: db.BoerseImageKind, formEl: HTMLFormElement, active: BoerseAccount) {
    const input = formEl.querySelector<HTMLInputElement>('input[name=imageFile]');
    const file = input?.files?.[0];
    if (file) await db.uploadBoerseImage(kind, file, active);
  }

  function accountPanel() {
    if (!authUser) {
      login();
      return;
    }
    if (!authUser.emailVerified) {
      modal(
        'E-Mail bestätigen',
        '<div class="stack"><p>Öffne den Bestätigungslink in deiner E-Mail und prüfe anschließend die Bestätigung.</p><div class="actions">' +
          button('Bestätigung prüfen', 'verify') +
          button('E-Mail erneut senden', 'resend') +
          button('Abmelden', 'logout') +
          '</div></div>'
      );
      return;
    }
    // Ein Ladefehler darf nicht zur erneuten Kontotyp-Auswahl führen: Ein
    // bereits vorhandenes Profil (mit unveränderlicher Rolle) würde sonst beim
    // „Profil anlegen“ überschrieben und von den Regeln abgelehnt.
    if (!account && accountFailedCode) {
      modal(
        'Konto nicht geladen',
        '<div class="stack"><p>Dein Börsenprofil konnte nicht geladen werden (Fehlercode: ' + escape(accountFailedCode) +
          '). Die Kontotyp-Auswahl bleibt gesperrt, damit ein bereits vorhandenes Profil nicht überschrieben wird.</p>' +
          '<div class="actions">' + button('Erneut laden', 'reloadAccount') + button('Abmelden', 'logout') + '</div></div>'
      );
      return;
    }
    if (!account) {
      modal(
        'Kontotyp festlegen',
        '<form class="stack">' +
          select('Kontotyp', 'role', roles, '', 'Rolle auswählen', true) +
          '<div class="stack" id="role-fields">' + orgFields() + '</div>' +
          submit('Profil anlegen') +
          '<div>' + button('Abmelden', 'logout') + '</div></form>',
        async (form) => {
          // Schutz vor Rollenwechsel: Existiert inzwischen doch ein Profil
          // (etwa nach einem zwischenzeitlichen Ladefehler), wird es geladen
          // statt überschrieben – die Rolle ist unveränderlich.
          const existing = await db.getAccount(authUser);
          if (existing) {
            close();
            await sync();
            notify('Für dieses Konto gibt es bereits ein Profil („' + existing.role + '“). Es wurde geladen.');
            return;
          }
          if (form.role === 'Privatperson') {
            const personal = normalizePrivateProfile(form);
            const problem = validatePrivateProfile(personal);
            if (problem) throw Error(problem);
            await db.createProfile('Privatperson', undefined, personal);
          } else {
            const org = orgProfileFromForm(form);
            const problem = validateOrgProfile(org);
            if (problem) throw Error(problem);
            await db.createProfile(form.role, org);
          }
          close();
          await sync();
          notify('Dein Konto wurde erstellt. Du kannst die Börse sofort nutzen.');
        }
      );
      const createForm = $<HTMLFormElement>('#boerse-modal-content form');
      const holder = $('#role-fields');
      if (createForm && holder) {
        createForm.addEventListener('change', (event) => {
          const target = event.target as HTMLSelectElement;
          if (target.name === 'role') {
            holder.innerHTML = target.value === 'Privatperson' ? privateFields() : orgFields();
          }
          if (target.name === 'legalForm') {
            const custom = $('#legal-custom');
            if (custom) custom.hidden = target.value !== 'Sonstige';
          }
        });
      }
      return;
    }
    if (account.role === 'Privatperson') {
      const active = account;
      modal(
        'Mein Konto',
        '<form class="stack"><p>' + escape(active.name) + ' · Privatperson</p>' +
          privateFields(active) +
          imageSection('avatar') +
          submit('Angaben speichern') +
          '<div class="actions">' + button('Abmelden', 'logout') + button('Konto löschen', 'accountDelete', '', 'danger') + '</div></form>',
        async (form, formEl) => {
          const personal = normalizePrivateProfile(form);
          const problem = validatePrivateProfile(personal);
          if (problem) throw Error(problem);
          await maybeUploadImage('avatar', formEl, active);
          await db.savePrivateProfile(personal, active);
          close();
          await sync();
          notify('Konto aktualisiert.');
        }
      );
      bindImageSection('avatar', active);
      return;
    }
    if (account.role === 'Vereinsadmin') {
      modal(
        'Mein Konto',
        '<div class="stack"><p>' + escape(account.name) + ' · Vereinsadmin</p><div class="actions">' +
          '<a class="btn dark" id="admin-link" href="#admin">Verwaltung</a>' +
          button('Abmelden', 'logout') +
          '</div></div>'
      );
      return;
    }
    const active = account;
    modal(
      'Mein Konto',
      '<form class="stack"><p>' + escape(active.name) + ' · ' + escape(active.role) + '</p>' +
        orgFields(active) +
        imageSection('logo') +
        submit('Angaben speichern') +
        '<div class="actions">' + button('Abmelden', 'logout') + button('Konto löschen', 'accountDelete', '', 'danger') + '</div></form>',
      async (form, formEl) => {
        const org = orgProfileFromForm(form);
        const problem = validateOrgProfile(org);
        if (problem) throw Error(problem);
        await maybeUploadImage('logo', formEl, active);
        await db.saveOrgProfile(org, active);
        close();
        await sync();
        notify('Konto aktualisiert.');
      }
    );
    bindImageSection('logo', active);
    const orgForm = $<HTMLFormElement>('#boerse-modal-content form');
    orgForm?.addEventListener('change', (event) => {
      const target = event.target as HTMLSelectElement;
      if (target.name === 'legalForm') {
        const custom = $('#legal-custom');
        if (custom) custom.hidden = target.value !== 'Sonstige';
      }
    });
  }

  // Bestätigung vor der endgültigen Kontolöschung. Der Umfang wird klar
  // benannt; die Löschung läuft serverseitig über /api/boerse/delete-account.
  function confirmAccountDelete() {
    if (!account || account.role === 'Vereinsadmin') return;
    const active = account;
    const imageLabel = active.role === 'Privatperson' ? 'Profilbild' : 'Logo';
    modal(
      'Konto löschen',
      '<form class="stack"><p>Dein Börsenkonto wird endgültig gelöscht. Entfernt werden:</p>' +
        '<ul class="note"><li>dein Börsenprofil einschließlich ' + imageLabel + '</li>' +
        '<li>sämtliche eigenen Einträge – Entwürfe, aktive und archivierte</li>' +
        '<li>die hinterlegten Kontaktadressen deiner Einträge</li>' +
        '<li>deine Börsen-Anmeldung (E-Mail/Passwort); sie wird ausschließlich für die Festivalbörse genutzt</li></ul>' +
        '<p class="note">Unterhaltungen und Antworten anderer Konten bleiben erhalten und werden mit „Eintrag gelöscht“ gekennzeichnet. Während der Löschung sind keine neuen Einträge möglich.</p>' +
        '<label>Passwort zur Bestätigung (frische Anmeldung)<input type="password" name="password" required autocomplete="current-password"></label>' +
        '<p class="form-error" id="account-delete-error" hidden></p>' +
        '<div class="actions">' + button('Abbrechen', 'cancel') +
        '<button class="btn danger" type="submit">Konto endgültig löschen</button></div></form>',
      async (form) => {
        const errorEl = $('#account-delete-error');
        try {
          await db.reauthenticate(form.password || '');
          await db.deleteAccount();
        } catch (error) {
          if (errorEl) {
            errorEl.textContent = errorLabel(error);
            errorEl.hidden = false;
          }
          return;
        }
        close();
        notify('Dein Börsenkonto wurde gelöscht.');
        go('start');
      }
    );
  }

  function newItem() {
    if (!account) {
      accountPanel();
      return;
    }
    const allowed = permissions[account.role];
    if (!allowed.length) {
      notify('Das Administratorkonto moderiert Einträge.');
      return;
    }
    if (allowed.length === 1) {
      void editor(allowed[0]);
      return;
    }
    modal(
      'Eintrag erstellen',
      '<div class="stack">' + allowed.map((key) => button(sections[key][2] + ' erstellen', 'editNew', key)).join('') + '</div>'
    );
  }

  // Sichtbarkeit der freiwilligen Kontaktadresse je Bereich (siehe Firestore-Regeln).
  const contactAudience: Record<BoerseSection, string> = {
    jobs: 'angemeldete Privatpersonen',
    auftraege: 'angemeldete Unternehmen',
    dienstleister: 'angemeldete Festivalveranstalter',
    fachkraefte: 'angemeldete Veranstalter und Unternehmen',
  };
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function editor(section: BoerseSection, item?: BoerseEntry) {
    if (!account || !permissions[account.role].includes(section) || (item && item.owner !== account.id)) return;
    const active = account;
    const initial: Partial<BoerseEntry> = item || {},
      extra = initial.extra || {};
    const personal = section === 'fachkraefte',
      isJob = section === 'jobs';
    const title = sections[section][2];
    // Ältere Beschäftigungsarten werden, soweit eindeutig, auf die aktuellen
    // abgebildet; die Praktikumsart wandert in das Unterfeld.
    const normalizedType = normalizeEmploymentType(initial.type || '');
    const initialKind = extra.Praktikumsart || internshipKindFromLegacyType(initial.type || '');
    // Bestehende freiwillige Kontaktadresse (nur für den Eigentümer lesbar).
    const existingEmail = item ? await db.getEntryContact(item.id) : null;
    // Privates Profilbild für die optionale Freigabe je Eintrag.
    const avatarUrl = personal ? await db.loadBoerseImage('avatar', active.id) : null;
    const hasFullName = Boolean(active.firstName && active.lastName);
    const experience = experienceYears(active.professionSince);
    const special: Record<BoerseSection, () => string> = {
      jobs: () =>
        field('Beginn bzw. Einsatzzeitraum', 'begin', extra.Beginn, 'date') +
        select('Arbeitszeitmodell', 'worktime', [...workTimeModels], extra.Arbeitszeitmodell || '', 'Modell auswählen') +
        field('Dauer', 'duration', extra.Dauer) +
        field('Bewerbungsfrist', 'deadline', extra.Bewerbungsfrist, 'date') +
        select(
          'Gesuchte Qualifikation (freiwillig)',
          'qualification',
          [...qualificationLevels],
          extra['Gesuchte Qualifikation'] || '',
          'Keine Angabe'
        ) +
        field('Voraussetzungen, z. B. Beruf oder Abschluss', 'requirements', extra.Voraussetzungen),
      auftraege: () =>
        field('Ausführungszeitraum', 'period', extra.Zeitraum) +
        field('Angebotsfrist', 'deadline', extra.Angebotsfrist, 'date') +
        field('Budgetrahmen', 'budget', extra.Budget),
      dienstleister: () => field('Einsatzgebiet', 'region', extra.Einsatzgebiet) + field('Referenzen', 'references', extra.Referenzen),
      fachkraefte: () => field('Verfügbarkeit', 'available', extra.Verfügbarkeit),
    };
    // Vergütungsangaben einer Stellenanzeige: Betrag oder Spanne mit Einheit,
    // „Unvergütet“ nur bei Praktika mit Angabe der gesetzlichen Ausnahme.
    const payBlock = isJob
      ? '<div class="two" id="internship-kind"' + (normalizedType === 'Praktikum' ? '' : ' hidden') + '>' +
        select('Praktikumsart', 'internshipKind', [...internshipKinds], initialKind, 'Art auswählen') +
        '</div>' +
        '<div class="two">' +
        '<label><span id="pay-label">' + escape(payFieldLabel(normalizedType)) + '</span> – Betrag oder von' +
        '<input name="payFrom" type="text" maxlength="40" placeholder="z. B. 2.400" value="' + escape(extra.VergütungVon) + '"></label>' +
        field('bis (optional, für eine Spanne)', 'payTo', extra.VergütungBis) +
        '</div>' +
        select('Einheit (brutto)', 'payUnit', [...payUnits], extra.VergütungEinheit || '', 'Einheit auswählen') +
        '<div class="stack" id="unpaid-block"' + (normalizedType === 'Praktikum' ? '' : ' hidden') + '>' +
        '<label class="check"><input type="checkbox" name="unpaid"' + (extra.VergütungAusnahme ? ' checked' : '') + '>Unvergütet (nur bei Praktika möglich)</label>' +
        field('Ausnahme, z. B. Pflichtpraktikum laut Studienordnung', 'unpaidReason', extra.VergütungAusnahme) +
        '<p class="note">' + escape(unpaidHint) + '</p>' +
        '</div>' +
        field('Bewerbungsweg', 'applyVia', extra.Bewerbungsweg || (item ? '' : 'Über das Börsenpostfach')) +
        '<p class="note">Hinweis: Formuliere Stellenbezeichnung und Anforderungen diskriminierungsfrei und neutral (z. B. „m/w/d“), ohne Vorgaben zu Alter, Geschlecht oder Herkunft.</p>'
      : '';
    modal(
      item ? 'Eintrag bearbeiten' : title + ' erstellen',
      '<form class="stack">' +
        field(personal ? 'Profilüberschrift' : isJob ? 'Stellenbezeichnung' : 'Titel', 'title', initial.title, 'text', true) +
        (personal
          ? '<div class="panel stack"><p class="eyebrow">Aus deinem Konto</p>' +
            '<p><strong>Angezeigter Name</strong> <span id="entry-name-preview">' +
            escape(entryDisplayName(active, initial.fullName === true)) + '</span></p>' +
            (active.profession ? '<p><strong>Erlernter Beruf</strong> ' + escape(active.profession) + '</p>' : '') +
            (experience != null ? '<p><strong>Berufserfahrung</strong> ' + escape(experienceLabel(experience)) + '</p>' : '') +
            (hasFullName
              ? '<label class="check"><input type="checkbox" name="fullName"' + (initial.fullName ? ' checked' : '') +
                '>Vollständigen Namen anzeigen (' + escape(active.firstName + ' ' + active.lastName) + ')</label>'
              : '<p class="note">Hinterlege Vor- und Nachnamen unter „Konto“, um sie optional freizugeben.</p>') +
            (avatarUrl
              ? '<label class="check"><input type="checkbox" name="photo"' + (initial.photo ? ' checked' : '') +
                '>Profilbild in diesem Eintrag anzeigen</label>' +
                '<img id="entry-photo-preview" class="boerse-image-preview small" src="' + escape(avatarUrl) +
                '" alt="Profilbild-Vorschau"' + (initial.photo ? '' : ' hidden') + '>'
              : db.storageConfigured
                ? '<p class="note">Lade unter „Konto“ ein Profilbild hoch, um es optional je Eintrag mitfreizugeben.</p>'
                : '') +
            '<p class="note">Standardmäßig wird dein Anzeigename ohne Bild gezeigt. Beruf und Berufserfahrung kommen aus deinem Konto und sind hier schreibgeschützt.</p></div>'
          : field(isJob ? 'Arbeitgeber bzw. Veranstalter' : 'Veranstalter oder Unternehmen', 'name', initial.name || active.name, 'text', true)) +
        '<div class="two">' +
        field(isJob ? 'Einsatzort' : 'Ort oder Region', 'place', initial.place, 'text', true) +
        select('Gewerk', 'trade', trades, initial.trade, 'Gewerk auswählen', true) +
        '</div>' +
        (isJob
          ? select('Beschäftigungsart', 'type', jobs, normalizedType, 'Art auswählen', true)
          : personal
            ? select('Gesuchte Einsatzart', 'type', personalTypes, normalizedType)
            : '') +
        '<div class="two">' + special[section]() + '</div><div class="two" id="training" hidden></div>' +
        payBlock +
        area(personal ? 'Zu meiner Person' : isJob ? 'Tätigkeit' : 'Beschreibung', 'description', initial.description) +
        '<label class="check"><input type="checkbox" name="emailEnabled"' + (existingEmail ? ' checked' : '') +
        '>Zusätzlich per E-Mail erreichbar</label>' +
        '<div class="stack" id="contact-email"' + (existingEmail ? '' : ' hidden') + '>' +
        field('Kontakt-E-Mail-Adresse', 'contactEmail', existingEmail || '', 'email') +
        '<p class="note">Sichtbar nur für angemeldete Konten, die diesen Eintrag kontaktieren dürfen (' + escape(contactAudience[section]) +
        '). Die Adresse wird getrennt vom Eintrag gespeichert und nie automatisch aus deiner Firebase-Anmeldung übernommen.</p>' +
        '</div>' +
        (personal
          ? '<label class="check"><input type="checkbox" name="visible" ' + (initial.state === 'Aktiv' ? 'checked' : '') +
            '>Profil für Veranstalter und Unternehmen freigeben</label>'
          : select(
              'Status',
              'state',
              ['Entwurf', 'Aktiv', 'Archiviert', ...(isJob ? ['Besetzt'] : section === 'auftraege' ? ['Vergeben'] : [])],
              initial.state || 'Entwurf',
              'Status auswählen',
              true
            )) +
        '<p class="note">Ein aktiver Eintrag wird in der Börse angezeigt. Entwürfe dürfen unvollständig bleiben; Pflichtfelder werden beim Veröffentlichen geprüft.</p>' +
        submit('Eintrag speichern') +
        '</form>',
      async (form) => {
        const unpaid = Boolean(form.unpaid) && form.type === 'Praktikum';
        const details: Record<string, string | undefined> = {
          Beruf: isJob ? form.trainingProfession : personal ? active.profession : undefined,
          'Im Beruf seit': personal ? active.professionSince : undefined,
          Wunschberuf: form.desired,
          Beginn: form.begin || form.desiredStart,
          Dauer: form.duration,
          Arbeitszeitmodell: form.worktime,
          Praktikumsart: isJob && form.type === 'Praktikum' ? form.internshipKind : '',
          VergütungVon: unpaid ? '' : (form.payFrom || '').trim(),
          VergütungBis: unpaid ? '' : (form.payTo || '').trim(),
          VergütungEinheit: unpaid || !(form.payFrom || '').trim() ? '' : form.payUnit,
          VergütungAusnahme: unpaid ? (form.unpaidReason || '').trim() : '',
          Bewerbungsweg: (form.applyVia || '').trim(),
          Bewerbungsfrist: isJob ? form.deadline : '',
          Zeitraum: form.period,
          Angebotsfrist: section === 'auftraege' ? form.deadline : '',
          Budget: form.budget,
          Einsatzgebiet: form.region,
          Referenzen: form.references,
          Verfügbarkeit: form.available,
          Voraussetzungen: form.requirements,
          'Gesuchte Qualifikation': isJob ? form.qualification : undefined,
        };
        const record: BoerseEntry = {
          id: initial.id || crypto.randomUUID(),
          owner: active.id,
          section,
          title: form.title.trim(),
          name: personal ? entryDisplayName(active, Boolean(form.fullName) && hasFullName) : form.name.trim(),
          place: form.place.trim(),
          trade: form.trade,
          type: form.type || '',
          description: form.description.trim(),
          state: personal ? (form.visible ? 'Aktiv' : 'Entwurf') : form.state,
          extra: Object.fromEntries(Object.entries(details).filter(([, v]) => v)) as Record<string, string>,
          ...(personal
            ? {
                fullName: Boolean(form.fullName) && hasFullName,
                photo: Boolean(form.photo) && Boolean(avatarUrl),
              }
            : {}),
        };
        if (!record.title || !record.name || !record.place || !record.description) {
          notify('Bitte fülle die Pflichtfelder aus.');
          return;
        }
        // Stellen-Pflichtfelder gelten beim Veröffentlichen bzw. Reaktivieren.
        if (isJob && record.state === 'Aktiv') {
          const problem = validateJobPublication(record);
          if (problem) {
            notify(problem);
            return;
          }
        }
        const emailEnabled = Boolean(form.emailEnabled);
        const contactEmail = (form.contactEmail || '').trim();
        if (emailEnabled && (!emailPattern.test(contactEmail) || contactEmail.length > 200)) {
          notify('Bitte gib eine gültige Kontakt-E-Mail-Adresse an.');
          return;
        }
        await db.saveEntry(record, Boolean(initial.id));
        if (emailEnabled) await db.saveEntryContact(record.id, contactEmail, active);
        else await db.clearEntryContact(record.id);
        close();
        await sync();
        notify('Eintrag gespeichert.');
      }
    );
    const emailToggle = $<HTMLInputElement>('#boerse-modal-content input[name=emailEnabled]');
    const emailBlock = $('#contact-email');
    if (emailToggle && emailBlock) {
      emailToggle.addEventListener('change', () => (emailBlock.hidden = !emailToggle.checked));
    }
    const fullNameToggle = $<HTMLInputElement>('#boerse-modal-content input[name=fullName]');
    const namePreview = $('#entry-name-preview');
    if (fullNameToggle && namePreview) {
      fullNameToggle.addEventListener('change', () => {
        namePreview.textContent = entryDisplayName(active, fullNameToggle.checked);
      });
    }
    // Vorschau zeigt, ob das private Profilbild in diesem Eintrag sichtbar ist.
    const photoToggle = $<HTMLInputElement>('#boerse-modal-content input[name=photo]');
    const photoPreview = $('#entry-photo-preview');
    if (photoToggle && photoPreview) {
      photoToggle.addEventListener('change', () => (photoPreview.hidden = !photoToggle.checked));
    }
    const typeInput = $<HTMLSelectElement>('#boerse-modal-content select[name=type]');
    if (!typeInput) return;
    const training = $('#training');
    function showFields() {
      const value = typeInput!.value;
      if (training) {
        training.hidden = false;
        if (value === 'Ausbildung' && isJob) {
          training.innerHTML = field('Ausbildungsberuf', 'trainingProfession', extra.Beruf, 'text', true);
        } else if (value === 'Suche Ausbildungsplatz' && personal) {
          training.innerHTML =
            field('Wunschberuf', 'desired', extra.Wunschberuf, 'text', true) +
            field('Gewünschter Beginn', 'desiredStart', extra.Beginn, 'month');
        } else {
          training.hidden = true;
          training.innerHTML = '';
        }
      }
      const payLabel = $('#pay-label');
      if (payLabel) payLabel.textContent = payFieldLabel(value);
      // Praktikumsart und „Unvergütet“ gibt es nur bei Praktika.
      const kindBlock = $('#internship-kind');
      if (kindBlock) kindBlock.hidden = value !== 'Praktikum';
      const unpaidBlock = $('#unpaid-block');
      if (unpaidBlock) unpaidBlock.hidden = value !== 'Praktikum';
    }
    typeInput.addEventListener('change', showFields);
    showFields();
  }

  function contactAllowed(item: BoerseEntry) {
    if (!account || item.owner === account.id) return false;
    if (item.section === 'jobs') return account.role === 'Privatperson';
    if (item.section === 'auftraege') return account.role === 'Unternehmen';
    if (item.section === 'dienstleister') return account.role === 'Festivalveranstalter';
    return orgRole();
  }

  async function detail(item?: BoerseEntry) {
    if (!item) return;
    const protectedProfile =
      item.section === 'fachkraefte' && item.owner !== account?.id && !(orgRole() || account?.role === 'Vereinsadmin');
    if (protectedProfile) {
      modal(
        'Fachkräfteprofil',
        '<p class="note">Vollständige Profile sind für angemeldete Veranstalter und Unternehmen sichtbar.</p><p style="margin-top:12px">' +
          button('Mein Konto', 'account') + '</p>'
      );
      return;
    }
    const personal = item.section === 'fachkraefte' && !item.demo;
    const own = Boolean(account && item.owner === account.id);
    // Freiwillige Kontaktadresse: nur für Eigentümer und kontaktberechtigte
    // Konten abrufbar (zusätzlich in Firestore erzwungen).
    let contactEmail: string | null = null;
    if (account && !item.demo && (own || contactAllowed(item))) {
      contactEmail = await db.getEntryContact(item.id);
    }
    const payText = item.section === 'jobs' ? composePayText(item.extra) : null;
    // Bilder: Organisations-Logo bei allen Einträgen der Organisation; das
    // private Profilbild nur, wenn es für diesen Eintrag mitfreigegeben wurde
    // (Zugriff zusätzlich über die Storage-Regeln begrenzt).
    let imageUrl: string | null = null;
    if (!item.demo) {
      if (item.section === 'fachkraefte') {
        if (item.photo === true) imageUrl = await db.loadBoerseImage('avatar', item.owner);
      } else {
        imageUrl = await db.loadBoerseImage('logo', item.owner);
      }
    }
    const hiddenKeys = ['VergütungVon', 'VergütungBis', 'VergütungEinheit', 'VergütungAusnahme', 'Im Beruf seit', ...(personal ? ['Beruf'] : [])];
    modal(
      item.title,
      '<div class="stack"><div class="badges"><span class="badge">' + escape(item.type || sections[item.section][0]) + '</span>' +
        (item.demo ? '<span class="badge demo">Beispieleintrag</span>' : '') +
        '</div>' +
        (imageUrl
          ? '<p class="boerse-entry-identity"><img class="boerse-image-preview small" src="' + escape(imageUrl) +
            '" alt="' + (item.section === 'fachkraefte' ? 'Profilbild' : 'Logo') + ' von ' + escape(item.name) + '"></p>'
          : '') +
        '<p>' + escape(item.name) + ' · ' + escape(item.place) + ' · ' + escape(item.trade) +
        '</p>' + (personal ? entryFacts(item) : '') +
        '<p class="description">' + escape(item.description) + '</p>' +
        Object.entries(item.extra)
          // Strukturierte Vergütungs- und Kontoangaben werden gesondert gerendert.
          .filter(([key]) => !hiddenKeys.includes(key))
          .map(([key, value]) => '<p><strong>' + escape(key) + '</strong> ' + escape(value) + '</p>')
          .join('') +
        (payText
          ? '<p><strong>' + escape(payFieldLabel(item.type)) + '</strong> ' + escape(payText) + '</p>' +
            (item.extra['VergütungAusnahme'] ? '<p class="note">' + escape(unpaidHint) + '</p>' : '')
          : '') +
        (contactEmail
          ? '<p><strong>E-Mail-Kontakt</strong> <a href="mailto:' + escape(contactEmail) + '">' + escape(contactEmail) + '</a></p>' +
            (own
              ? '<p class="note">Diese Adresse sehen nur angemeldete Konten, die deinen Eintrag kontaktieren dürfen (' +
                escape(contactAudience[item.section]) + ').</p>'
              : '')
          : '') +
        '<div class="actions">' +
        (item.state === 'Aktiv' && (!account || contactAllowed(item)) ? button('Kontakt aufnehmen', 'contact', item.id, '') : '') +
        (account && item.owner !== account.id ? button('Melden', 'report', item.id) : '') +
        '</div></div>'
    );
  }

  function compose(item?: BoerseEntry) {
    if (!item) return;
    if (!account) {
      accountPanel();
      return;
    }
    if (!contactAllowed(item)) {
      notify('Für diese Aktion fehlt die Freigabe.');
      return;
    }
    const action = { jobs: 'Bewerbung', auftraege: 'Angebot', dienstleister: 'Anfrage', fachkraefte: 'Direktnachricht' }[item.section];
    modal(
      action + ' · ' + item.title,
      '<form class="stack"><p class="note">Deine Nachricht wird im Börsenpostfach der anderen Seite angezeigt.</p>' +
        (item.section === 'auftraege' ? field('Preis oder Preisrahmen', 'price') : '') +
        area('Nachricht', 'message', '', 3000) +
        submit(action + ' senden') +
        '</form>',
      async (form) => {
        if (!form.message.trim()) return;
        await db.startThread(item, action, form.message.trim(), form.price, account!);
        close();
        await sync();
        go('nachrichten');
        notify(action + ' gesendet.');
      }
    );
  }

  // Bestätigung vor dem endgültigen Löschen; Fehler erscheinen direkt im Dialog.
  function confirmDelete(item?: BoerseEntry) {
    if (!item || !account || !canDeleteEntry(account.id, item)) return;
    modal(
      'Eintrag löschen',
      '<form class="stack"><p>Soll der Eintrag <strong>„' + escape(item.title) + '“</strong> endgültig gelöscht werden?</p>' +
        '<p class="note">Bestehende Unterhaltungen bleiben mit dem Hinweis „Eintrag gelöscht“ erhalten.</p>' +
        '<p class="form-error" id="delete-error" hidden></p>' +
        '<div class="actions">' + button('Abbrechen', 'cancel') +
        '<button class="btn danger" type="submit">Endgültig löschen</button></div></form>',
      async () => {
        try {
          await db.deleteEntry(item, account!);
        } catch (error) {
          const errorEl = $('#delete-error');
          if (errorEl) {
            errorEl.textContent = errorLabel(error);
            errorEl.hidden = false;
          }
          return;
        }
        close();
        await sync();
        notify('Eintrag gelöscht.');
      }
    );
  }

  function inbox() {
    return (
      intro('Nachrichten', 'Bewerbungen, Angebote und Direktanfragen.') +
      '<section class="section">' +
      (messagesFailedCode
        ? failurePanel('Deine Nachrichten konnten nicht geladen werden. Dein Konto ist davon nicht betroffen.', messagesFailedCode)
        : messages.length
        ? messages
            .map(
              (m) =>
                '<article class="panel stack"><p class="eyebrow">' + escape(m.action) + ' · ' +
                (m.from === account!.id ? 'Gesendet' : 'Eingegangen') +
                (m.entryDeleted ? ' · Eintrag gelöscht' : '') + '</p><h3>' + escape(m.title) +
                '</h3><p class="description">' + escape(m.text) + '</p>' +
                (m.price ? '<p>Preisrahmen ' + escape(m.price) + '</p>' : '') +
                m.replies
                  .map((r) => '<p class="message"><strong>' + escape(r.name) + '</strong><br>' + escape(r.text) + '</p>')
                  .join('') +
                (m.to ? '<div>' + button('Antworten', 'reply', m.id) + '</div>' : '') +
                '</article>'
            )
            .join('')
        : '<div class="panel">Dein Postfach ist leer.</div>') +
      '</section>'
    );
  }

  function manage() {
    const own = records().filter((item) => item.owner === account!.id);
    const failure = entryFailure('eigene');
    return (
      intro('Meine Einträge', 'Entwürfe, veröffentlichte Einträge und dein Profil verwalten.') +
      '<section class="section">' +
      button('Eintrag erstellen', 'new', '', 'dark') +
      (failure
        ? failurePanel('Deine Einträge konnten nicht geladen werden. Dein Konto ist davon nicht betroffen.', failure.code)
        : '') +
      (own.length
        ? own
            .map(
              (item) =>
                '<article class="panel stack"><h3>' + escape(item.title) + '</h3><p>' + escape(sections[item.section][0]) + ' · ' +
                escape(item.state) + '</p><div class="actions">' +
                button('Vorschau', 'detail', item.id) +
                button('Bearbeiten', 'edit', item.id) +
                (item.state !== 'Archiviert' ? button('Archivieren', 'archive', item.id) : '') +
                button('Löschen', 'delete', item.id, 'danger') +
                '</div></article>'
            )
            .join('')
        : failure
          ? ''
          : '<div class="panel">Du hast noch keine Einträge erstellt.</div>') +
      '</section>'
    );
  }

  function admin() {
    if (account!.role !== 'Vereinsadmin') return intro('Verwaltung', 'Dieser Bereich ist für die Vereinsverwaltung freigegeben.');
    const allEntries = records();
    return (
      intro('Verwaltung', 'Meldungen und Einträge moderieren.') +
      '<section class="section"><h2>Meldungen</h2>' +
      (reportsFailedCode
        ? failurePanel('Die Meldungen konnten nicht geladen werden.', reportsFailedCode)
        : reports.length
        ? reports
            .map(
              (r) =>
                '<article class="panel stack"><h3>' + escape(r.title) + '</h3><p class="description">' + escape(r.reason) +
                '</p><p>' + escape(r.status) + '</p>' +
                (r.status === 'Offen' ? '<div>' + button('Als bearbeitet markieren', 'resolve', r.id) + '</div>' : '') +
                '</article>'
            )
            .join('')
        : '<p class="panel">Keine Meldungen vorhanden.</p>') +
      '<h2 class="admin-heading">Einträge</h2>' +
      (entryFailure('alle')
        ? failurePanel('Die Einträge konnten nicht vollständig geladen werden.', entryFailure('alle')!.code)
        : '') +
      allEntries
        .map(
          (item) =>
            '<article class="panel stack"><h3>' + escape(item.title) + '</h3><p>' + escape(item.state) + '</p><div class="actions">' +
            button('Vorschau', 'detail', item.id) +
            (item.state === 'Aktiv' || item.state === 'Ausgeblendet'
              ? button(item.state === 'Aktiv' ? 'Ausblenden' : 'Wieder einblenden', 'moderate', item.id)
              : '') +
            '</div></article>'
        )
        .join('') +
      '</section>'
    );
  }

  async function reloadMessages(context: number) {
    if (!account) return;
    try {
      const conversations = await db.listMessages(account);
      if (context !== revision) return;
      messages = conversations;
      messagesFailedCode = null;
      render();
    } catch {
      // Anzeige bleibt beim letzten Stand; der reguläre sync meldet Fehler.
    }
  }

  function render() {
    const view = current(),
      shell = $('#boerse-account');
    if (!shell) return;
    // Glocke neben „Nachrichten“, solange eingehende Nachrichten ungelesen sind.
    const bell = unreadIds.length
      ? '<span class="boerse-bell"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.5L4 16h16l-2-3.5V9a6 6 0 0 0-6-6Z"/><path d="M10 16a2 2 0 0 0 4 0"/></svg><span class="boerse-sr-only">Ungelesene Nachrichten</span></span>'
      : '';
    shell.innerHTML = account
      ? '<a class="btn ghost" href="#eintraege">Einträge</a><a class="btn ghost boerse-msg-link" href="#nachrichten">Nachrichten' + bell + '</a>' +
        button('Konto', 'account', '', '')
      : authUser
        ? button(accountFailedCode ? 'Konto' : 'Konto vervollständigen', 'account', '', '')
        : button('Anmelden', 'login', '', 'ghost') + button('Registrieren', 'register', '', '');
    root.querySelectorAll<HTMLAnchorElement>('.boerse-nav a').forEach((a) => {
      const isActive = a.hash === '#' + view;
      a.classList.toggle('active', isActive);
      if (isActive) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    let content: string;
    if (view === 'start') content = home();
    else if (sections[view as BoerseSection] || view === 'suche') content = listing(view);
    else if (!account)
      content =
        intro('Mein Konto', 'Melde dich an und vervollständige dein Konto.') +
        '<section class="section">' + button(authUser ? 'Konto öffnen' : 'Anmelden', 'account', '', 'dark') + '</section>';
    else if (view === 'eintraege') content = manage();
    else if (view === 'nachrichten') content = inbox();
    else if (view === 'admin') content = admin();
    else content = home();
    $('#boerse-main')!.innerHTML = content;
    if ($('#results')) hits(view);
    // Postfach geöffnet: eingehende Nachrichten als gelesen bestätigen. Der
    // Snapshot leert daraufhin unreadIds, die Glocke verschwindet ohne Neuladen.
    if (view === 'nachrichten' && account && unreadIds.length && !messagesFailedCode) {
      const key = unreadIds.join(',');
      if (markedRead !== key) {
        markedRead = key;
        void db.markThreadsRead(account, unreadIds).catch(() => {});
      }
    }
  }

  function go(hash: string) {
    if (location.hash === '#' + hash) render();
    else location.hash = hash;
  }

  const itemById = (id?: string) => records().find((item) => item.id === id);
  const actions: Record<string, (value?: string) => void> = {
    login: () => login(),
    register: () => login(true),
    new: newItem,
    editNew: (section) => void editor(section as BoerseSection),
    detail: (id) => void detail(itemById(id)),
    edit: (id) => {
      const item = itemById(id);
      if (item) void editor(item.section, item);
    },
    delete: (id) => confirmDelete(itemById(id)),
    accountDelete: confirmAccountDelete,
    cancel: close,
    contact: (id) => compose(itemById(id)),
    archive: (id) =>
      void perform(async () => {
        const entry = itemById(id);
        if (!account || entry?.owner !== account.id) return;
        await db.changeState(id!, 'Archiviert');
        close();
        await sync();
        notify('Eintrag archiviert.');
      }),
    account: accountPanel,
    logout: () =>
      void perform(async () => {
        await db.logout();
        close();
        go('start');
      }),
    verify: () =>
      void perform(async () => {
        const user = await db.refreshUser();
        close();
        await sync(user);
        accountPanel();
      }),
    // Lädt das Konto nach einem Ladefehler erneut, ohne die Kontotyp-Auswahl
    // freizugeben.
    reloadAccount: () =>
      void perform(async () => {
        await sync();
        close();
        accountPanel();
      }),
    resend: () =>
      void perform(async () => {
        await db.resendVerification();
        notify('Bestätigungslink angefordert.');
      }),
    reset: () =>
      modal(
        'Passwort zurücksetzen',
        '<form class="stack">' + field('E-Mail-Adresse', 'email', '', 'email', true) + submit('Link anfordern') + '</form>',
        async (form) => {
          try {
            await db.resetPassword(form.email.trim());
          } catch (error) {
            if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error;
          }
          close();
          notify('Wenn ein Konto zu dieser Adresse vorhanden ist, wird ein Link versendet.');
        }
      ),
    reply: (id) => {
      const message = messages.find((item) => item.id === id);
      if (!message) return;
      modal(
        'Antwort schreiben',
        '<form class="stack">' + area('Antwort', 'message', '', 3000) + submit('Antwort senden') + '</form>',
        async (form) => {
          if (!form.message.trim()) return;
          await db.replyTo(id!, form.message.trim(), account!);
          close();
          await sync();
          notify('Antwort gesendet.');
        }
      );
    },
    report: (id) => {
      const item = itemById(id);
      if (!account || !item) return;
      modal(
        'Eintrag melden',
        '<form class="stack">' + area('Grund für die Meldung', 'reason', '', 800) + submit('Meldung senden') + '</form>',
        async (form) => {
          if (!form.reason.trim()) return;
          await db.reportEntry(item, form.reason.trim(), account!);
          close();
          notify('Meldung an die Vereinsverwaltung gesendet.');
        }
      );
    },
    resolve: (id) =>
      void perform(async () => {
        if (account?.role !== 'Vereinsadmin') return;
        await db.resolveReport(id!);
        await sync();
      }),
    moderate: (id) =>
      void perform(async () => {
        if (account?.role !== 'Vereinsadmin') return;
        const item = itemById(id);
        if (!item) return;
        await db.changeState(id!, item.state === 'Aktiv' ? 'Ausgeblendet' : 'Aktiv');
        await sync();
      }),
  };

  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    const element = target?.closest<HTMLElement>('[data-action]');
    if (element) {
      actions[element.dataset.action || '']?.(element.dataset.value);
      return;
    }
    if (target?.closest('.close,#admin-link')) close();
  };
  const onChange = (event: Event) => {
    const target = event.target as HTMLSelectElement;
    if (target.matches('#filters select[name=type]')) target.form?.requestSubmit();
  };
  const onSubmit = (event: Event) => {
    const formEl = event.target as HTMLFormElement;
    if (!['search', 'filters'].includes(formEl.id)) return;
    event.preventDefault();
    const form = Object.fromEntries(new FormData(formEl)) as FormValues;
    if (formEl.id === 'search') {
      query = { text: form.text.trim(), place: '', trade: '', type: '', start: '', sector: '', qualification: '' };
      go('suche');
      return;
    }
    query = {
      text: form.text.trim(),
      place: form.place.trim(),
      trade: form.trade,
      type: form.type || '',
      start: form.start || '',
      sector: form.sector || '',
      qualification: form.qualification || '',
    };
    render();
  };
  const onHashChange = () => {
    if (current() !== 'suche')
      query = {
        text: '',
        place: '',
        trade: '',
        type: location.hash.endsWith('?ausbildung') ? 'Ausbildung' : '',
        start: '',
        sector: '',
        qualification: '',
      };
    close();
    render();
    window.scrollTo(0, 0);
  };

  root.addEventListener('click', onClick);
  const main = $('#boerse-main')!;
  main.addEventListener('change', onChange);
  main.addEventListener('submit', onSubmit);
  window.addEventListener('hashchange', onHashChange);
  if (location.hash.endsWith('?ausbildung')) query.type = 'Ausbildung';
  render();
  const unsubscribe = db.watch((user) => void sync(user));

  return () => {
    revision++;
    unsubscribe();
    unreadWatcher?.();
    window.removeEventListener('hashchange', onHashChange);
    root.removeEventListener('click', onClick);
    main.removeEventListener('change', onChange);
    main.removeEventListener('submit', onSubmit);
    clearTimeout(toastTimer);
  };
}
