import type { CSSProperties } from 'react';
import type { LiveEditorBoxStyle, LiveEditorContent } from './schema';

export interface ResolvedLiveBoxStyle {
  desktop?: LiveEditorBoxStyle;
  mobile?: LiveEditorBoxStyle;
}

export const emptyLiveEditorContent: LiveEditorContent = {
  richText: {},
  boxStyles: {},
};

export function escapeEditorHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function textToHtml(value: string) {
  return escapeEditorHtml(value).replace(/\n/g, '<br />');
}

export function textParagraphHtml(text: string, className: string) {
  return `<p class="${className}">${textToHtml(text)}</p>`;
}

function stripDangerousMarkup(html: string) {
  return html
    .replace(/<\/?(script|style)[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\son[a-z]+="[^"]*"/gi, '')
    .replace(/\son[a-z]+='[^']*'/gi, '')
    .replace(/\son[a-z]+=[^\s>]+/gi, '');
}

// Schriftarten und -größen, die die Werkzeugleiste des Live-Editors anbietet. Nur diese Werte bleiben
// als Inline-Style erhalten. Aus Word oder Outlook eingefügter Text bringt eigene Angaben mit
// („font-family: Aptos“, „font-size: 11pt“, „font-weight: 400“) – damit stand das Impressum in einer
// anderen Schrift als der Rest der Seite.
export const LIVE_EDITOR_FONT_FAMILIES = ['Cinzel', 'Exo 2', 'Georgia', 'Segoe UI'];
export const LIVE_EDITOR_FONT_SIZES = ['14px', '16px', '18px', '20px', '24px', '28px', '32px', '40px'];

function isEditorStyleValue(property: string, rawValue: string) {
  const value = rawValue.replace(/["']/g, '').trim().toLowerCase();

  if (property === 'font-family') {
    return LIVE_EDITOR_FONT_FAMILIES.some((fontFamily) => fontFamily.toLowerCase() === value);
  }

  if (property === 'font-size') {
    return LIVE_EDITOR_FONT_SIZES.includes(value);
  }

  // Fett, kursiv und unterstrichen setzt der Editor über Tags (<b>, <i>, <u>). Als Style kommen sie nur
  // aus eingefügtem Text; „normal“ und „400“ würden dort eine fette Überschrift wieder dünn machen.
  return !['normal', '400', 'none', 'initial', 'inherit'].includes(value);
}

function sanitizeStyleAttribute(value: string) {
  const allowedDeclarations = value
    .split(';')
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => declaration.split(':').map((part) => part.trim()))
    .filter(([property, rawValue]) => {
      if (!property || !rawValue) {
        return false;
      }

      if (!['font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration'].includes(property.toLowerCase())) {
        return false;
      }

      return /^[a-zA-Z0-9\s,'".%()-]+$/.test(rawValue) && isEditorStyleValue(property.toLowerCase(), rawValue);
    })
    .map(([property, rawValue]) => `${property}: ${rawValue}`);

  return allowedDeclarations.join('; ');
}

function sanitizeStyleAttributes(html: string) {
  return html.replace(/\s*style="([^"]*)"/gi, (_, styleValue) => {
    // Der Browser schreibt Anführungszeichen im Attribut als &quot; („Exo 2“, „Segoe UI“).
    const sanitized = sanitizeStyleAttribute(String(styleValue).replace(/&quot;/g, "'"));
    return sanitized ? ` style="${sanitized}"` : '';
  });
}

// Erlaubte Tags im Live-Editor. Aufzählungen (ul/ol/li) gehören dazu: Fehlen sie hier, löscht jedes
// Speichern die Listenstruktur und die Punkte laufen zu einem Absatz zusammen.
export function sanitizeLiveEditorHtml(value: string) {
  const stripped = sanitizeStyleAttributes(
    stripDangerousMarkup(value).replace(/<(?!\/?(b|strong|i|em|u|br|span|p|div|ul|ol|li)\b)[^>]+>/gi, ''),
  );

  return stripped.trim() || '<p></p>';
}

function sanitizeCssValue(value?: string) {
  if (!value) {
    return undefined;
  }

  const trimmed = value.trim();
  return /^-?\d+(\.\d+)?(px|%|rem|vw|vh)$/.test(trimmed) ? trimmed : undefined;
}

export function sanitizeLiveEditorBoxStyle(style: Partial<LiveEditorBoxStyle>) {
  const sanitized = {
    width: sanitizeCssValue(style.width),
    height: sanitizeCssValue(style.height),
    minHeight: sanitizeCssValue(style.minHeight),
    x: sanitizeCssValue(style.x),
    y: sanitizeCssValue(style.y),
  } satisfies LiveEditorBoxStyle;

  return Object.fromEntries(Object.entries(sanitized).filter(([, value]) => value !== undefined)) as LiveEditorBoxStyle;
}

// Ein Block, der nichts Sichtbares enthält: <div><br></div>, <p>&nbsp;</p>, <div></div> oder ein loses <br>.
// Der Browser-Editor legt solche Blöcke bei jedem Enter am Textende an.
const EMPTY_BLOCK_SOURCE = String.raw`(?:<(div|p)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*/?>)*</\1>|<br\s*/?>|&nbsp;|\s)`;
const LEADING_EMPTY_BLOCKS = new RegExp(`^${EMPTY_BLOCK_SOURCE}+`, 'i');
const TRAILING_EMPTY_BLOCKS = new RegExp(`${EMPTY_BLOCK_SOURCE}+$`, 'i');
const REPEATED_EMPTY_BLOCKS = /(<(div|p)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>)*<\/\2>)(?:\s*<(div|p)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>)*<\/\3>)+/gi;

/**
 * Entfernt für die Anzeige leere Blöcke am Anfang und Ende eines Live-Editor-Texts, fasst mehrere
 * Leerzeilen hintereinander zu einer zusammen und streicht Leerzeichen am Anfang und Ende eines
 * Blocks. Gespeichert bleibt der Text unverändert – die Leerblöcke haben aber Boxen unten aufgebläht
 * und Texte nach unten verschoben, ein mitkopiertes Leerzeichen am Zeilenanfang hat Zeilen eingerückt.
 */
export function trimLiveHtml(html: string) {
  return html
    .replace(LEADING_EMPTY_BLOCKS, '')
    .replace(TRAILING_EMPTY_BLOCKS, '')
    .replace(REPEATED_EMPTY_BLOCKS, '$1')
    .replace(/(?:&nbsp;|\s)+(<\/(?:div|p|li)>)/gi, '$1')
    .replace(/(<(?:div|p|li)(?:\s[^>]*)?>)(?:&nbsp;|\s)+/gi, '$1');
}

/** Enthält das HTML sichtbaren Text? Leere Absätze, Zeilenumbrüche und leere Spans zählen nicht. */
export function hasVisibleLiveText(html: string) {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim().length > 0;
}

/**
 * Liefert den gespeicherten Text für die Anzeige: `undefined`, wenn zum Schlüssel nichts gespeichert
 * ist (dann gilt der Standardtext), und einen leeren String, wenn ein Admin den Text bewusst geleert
 * hat. Ein geleerter Text darf nicht auf den Standardtext zurückfallen – sonst tauchen gelöschte
 * Abschnitte wieder auf (so geschehen in der Datenschutzerklärung).
 */
function resolveStoredLiveHtml(liveEditor: LiveEditorContent | undefined, key: string) {
  const stored = liveEditor?.richText[key];

  if (typeof stored !== 'string' || !stored.trim()) {
    return undefined;
  }

  const html = trimLiveHtml(sanitizeStyleAttributes(stored));
  return hasVisibleLiveText(html) ? html : '';
}

export function resolveLiveHtml(liveEditor: LiveEditorContent | undefined, key: string, fallbackText: string) {
  return resolveStoredLiveHtml(liveEditor, key) ?? textToHtml(fallbackText);
}

export function resolveLiveRichHtml(liveEditor: LiveEditorContent | undefined, key: string, fallbackHtml: string) {
  return resolveStoredLiveHtml(liveEditor, key) ?? fallbackHtml;
}

export function resolveLiveBoxStyle(liveEditor: LiveEditorContent | undefined, key: string): ResolvedLiveBoxStyle | undefined {
  const desktop = liveEditor?.boxStyles[key];
  const mobile = liveEditor?.boxStyles[`${key}@mobile`];

  if (!desktop && !mobile) {
    return undefined;
  }

  return {
    desktop,
    mobile,
  };
}