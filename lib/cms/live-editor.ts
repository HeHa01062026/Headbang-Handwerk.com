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

      if (!['font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration'].includes(property)) {
        return false;
      }

      return /^[a-zA-Z0-9\s,'".%()-]+$/.test(rawValue);
    })
    .map(([property, rawValue]) => `${property}: ${rawValue}`);

  return allowedDeclarations.join('; ');
}

// Erlaubte Tags im Live-Editor. Aufzählungen (ul/ol/li) gehören dazu: Fehlen sie hier, löscht jedes
// Speichern die Listenstruktur und die Punkte laufen zu einem Absatz zusammen.
export function sanitizeLiveEditorHtml(value: string) {
  const stripped = stripDangerousMarkup(value)
    .replace(/<(?!\/?(b|strong|i|em|u|br|span|p|div|ul|ol|li)\b)[^>]+>/gi, '')
    .replace(/style="([^"]*)"/gi, (_, styleValue) => {
      const sanitized = sanitizeStyleAttribute(styleValue);
      return sanitized ? `style="${sanitized}"` : '';
    });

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
 * Leerzeilen hintereinander zu einer zusammen und streicht Leerzeichen vor einem Blockende.
 * Gespeichert bleibt der Text unverändert – die Leerblöcke haben aber Boxen unten aufgebläht und
 * Texte nach unten verschoben.
 */
export function trimLiveHtml(html: string) {
  return html
    .replace(LEADING_EMPTY_BLOCKS, '')
    .replace(TRAILING_EMPTY_BLOCKS, '')
    .replace(REPEATED_EMPTY_BLOCKS, '$1')
    .replace(/(?:&nbsp;|\s)+(<\/(?:div|p|li)>)/gi, '$1');
}

export function resolveLiveHtml(liveEditor: LiveEditorContent | undefined, key: string, fallbackText: string) {
  const html = trimLiveHtml(liveEditor?.richText[key] ?? '');
  return html ? html : textToHtml(fallbackText);
}

export function resolveLiveRichHtml(liveEditor: LiveEditorContent | undefined, key: string, fallbackHtml: string) {
  const html = trimLiveHtml(liveEditor?.richText[key] ?? '');
  return html ? html : fallbackHtml;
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