'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { LIVE_EDITOR_FONT_FAMILIES, LIVE_EDITOR_FONT_SIZES } from '@/lib/cms/live-editor';
import { toggleBulletList } from './live-editor-lists';

type SupportedTag = 'div' | 'p' | 'span' | 'h1' | 'h2' | 'h3';

interface LiveEditableTextProps {
  as?: SupportedTag;
  className?: string;
  editorKey: string;
  initialHtml: string;
  isAdmin: boolean;
  title?: string;
  normalizeTypography?: boolean;
  /**
   * Für längere Textblöcke: zeigt den Button „Aufzählung“ und gibt dem Text die Klasse
   * `rich-text-lists`, die die Listenpunkte per CSS zeichnet (Seite und Editor). Nicht für
   * Überschriften oder Buttontexte, dort ergibt eine Liste keinen Sinn.
   */
  allowLists?: boolean;
}

// Die Listen stehen in lib/cms/live-editor.ts, weil der Filter beim Speichern nur diese Werte durchlässt.
const FONT_FAMILIES = LIVE_EDITOR_FONT_FAMILIES.map((fontFamily) => ({ label: fontFamily, value: fontFamily }));

const BLOCK_ELEMENT_PATTERN = /<(div|p|ul|ol|li)\b/i;

const FONT_SIZES = LIVE_EDITOR_FONT_SIZES;
const DEFAULT_TEXT_COLOR = '#f5e7d5';

function applyExecCommand(command: 'bold' | 'italic' | 'underline') {
  document.execCommand('styleWithCSS', false, 'false');
  document.execCommand(command, false);
}

function wrapSelectionWithStyle(style: Partial<CSSStyleDeclaration>) {
  const selection = window.getSelection();

  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return;
  }

  const range = selection.getRangeAt(0);
  const wrapper = document.createElement('span');

  Object.assign(wrapper.style, style);
  wrapper.appendChild(range.extractContents());
  range.insertNode(wrapper);
  selection.removeAllRanges();

  const nextRange = document.createRange();
  nextRange.selectNodeContents(wrapper);
  selection.addRange(nextRange);
}

function isSelectionInsideEditor(selection: Selection, editor: HTMLDivElement) {
  if (!selection.anchorNode) {
    return false;
  }

  return editor.contains(selection.anchorNode);
}

function stripTypographyStyles(html: string) {
  return html
    .replace(/\salign=("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/style=("([^"]*)"|'([^']*)')/gi, (fullMatch, _styleAttr, doubleQuoted, singleQuoted) => {
    const rawValue = (doubleQuoted ?? singleQuoted ?? '').trim();

    if (!rawValue) {
      return '';
    }

    const filteredDeclarations = rawValue
      .split(';')
      .map((declaration: string) => declaration.trim())
      .filter(Boolean)
      .filter((declaration: string) => {
        const property = declaration.split(':')[0]?.trim().toLowerCase();

        return property && !['color', 'font-size', 'font-family', 'font-weight', 'line-height', 'text-align'].includes(property);
      });

    if (filteredDeclarations.length === 0) {
      return '';
    }

    return `style="${filteredDeclarations.join('; ')}"`;
    });
}

function hasVisibleText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim().length > 0;
}

export function LiveEditableText({ as = 'div', className, editorKey, initialHtml, isAdmin, title, normalizeTypography = false, allowLists = false }: LiveEditableTextProps) {
  const router = useRouter();
  const editorRef = useRef<HTMLDivElement | null>(null);
  const selectionRef = useRef<Range | null>(null);
  const [html, setHtml] = useState(initialHtml);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setHtml(initialHtml);
  }, [initialHtml]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || !editorRef.current) {
      return;
    }

    editorRef.current.innerHTML = html;
    editorRef.current.focus();
    // Enter auf einem leeren Listenpunkt beendet die Liste. Der Browser legt danach einen neuen Block
    // an – bei Textblöcken mit Listen ein <p> wie die übrigen Absätze, sonst wie bisher ein <div>.
    // Die Einstellung gilt für das ganze Dokument, deshalb bei jedem Öffnen neu setzen.
    document.execCommand('defaultParagraphSeparator', false, allowLists ? 'p' : 'div');
  }, [html, isOpen, allowLists]);

  useEffect(() => {
    if (!isOpen || !editorRef.current) {
      return;
    }

    function handleSelectionChange() {
      if (!editorRef.current) {
        return;
      }

      const selection = window.getSelection();

      if (!selection || selection.rangeCount === 0 || !isSelectionInsideEditor(selection, editorRef.current)) {
        return;
      }

      selectionRef.current = selection.getRangeAt(0).cloneRange();
    }

    document.addEventListener('selectionchange', handleSelectionChange);

    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [isOpen]);

  function captureSelection() {
    if (!editorRef.current) {
      return;
    }

    const selection = window.getSelection();

    if (!selection || selection.rangeCount === 0 || !isSelectionInsideEditor(selection, editorRef.current)) {
      return;
    }

    selectionRef.current = selection.getRangeAt(0).cloneRange();
  }

  function restoreSelection() {
    const selection = window.getSelection();

    if (editorRef.current && selection && selection.rangeCount > 0 && isSelectionInsideEditor(selection, editorRef.current)) {
      selectionRef.current = selection.getRangeAt(0).cloneRange();
      return true;
    }

    if (!editorRef.current || !selectionRef.current) {
      return false;
    }

    editorRef.current.focus();

    if (!selection) {
      return false;
    }

    selection.removeAllRanges();
    selection.addRange(selectionRef.current);
    return true;
  }

  function handleFormat(command: 'bold' | 'italic' | 'underline') {
    if (!restoreSelection()) {
      return;
    }

    applyExecCommand(command);
    captureSelection();
  }

  function handleBulletList() {
    const selection = window.getSelection();

    if (!editorRef.current || !restoreSelection() || !selection || selection.rangeCount === 0) {
      return;
    }

    toggleBulletList(editorRef.current, selection.getRangeAt(0));
    captureSelection();
  }

  function handleStyleWrap(style: Partial<CSSStyleDeclaration>) {
    if (!restoreSelection()) {
      return;
    }

    wrapSelectionWithStyle(style);
    captureSelection();
  }

  async function save() {
    if (!editorRef.current) {
      return;
    }

    setIsSaving(true);

    try {
      const nextHtml = editorRef.current.innerHTML;
      const response = await fetch('/api/cms/live-editor', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          kind: 'richText',
          key: editorKey,
          html: nextHtml,
        }),
      });

      if (!response.ok) {
        throw new Error('save-failed');
      }

      setHtml(nextHtml);
      setIsOpen(false);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  const renderedHtml = normalizeTypography ? stripTypographyStyles(html) : html;
  const showPlaceholder = isAdmin && !hasVisibleText(renderedHtml);
  const displayHtml = showPlaceholder ? `<span style="opacity:.7">${title || 'Text hinzufügen'}</span>` : renderedHtml;
  // Ein <p> darf keine Blöcke enthalten. Drückt jemand im Editor Enter, entstehen aber <div>-Zeilen.
  // Der HTML-Parser schließt den Absatz dann vor dem ersten <div>, Server und Browser erzeugen
  // verschiedene Seiten und React meldet einen Hydration-Fehler (live auf /veranstaltungen).
  // In dem Fall wird ein <div> mit denselben Klassen ausgegeben.
  const Component = as === 'p' && BLOCK_ELEMENT_PATTERN.test(displayHtml) ? 'div' : as;

  return (
    <>
      <Component
        className={`${className || ''}${allowLists ? ' rich-text-lists' : ''}${isAdmin ? ' cursor-pointer rounded-md outline outline-1 outline-dashed outline-transparent transition hover:outline-[#ff9d3c]/45' : ''}${showPlaceholder ? ' inline-block min-h-[1.5rem] min-w-[8rem] text-[#ffcf98]' : ''}`}
        dangerouslySetInnerHTML={{ __html: displayHtml }}
        onClick={isAdmin ? () => setIsOpen(true) : undefined}
        title={isAdmin ? title || 'Zum Bearbeiten anklicken' : undefined}
      />

      {isOpen && isMounted ? createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-[1.6rem] border border-[#704321] bg-[#120d0a] p-5 shadow-[0_30px_70px_rgba(0,0,0,0.45)] sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ffbf76]">Live Editor</p>
                <h3 className="mt-2 text-2xl font-black text-[#fff0da]">{title || 'Inhalt bearbeiten'}</h3>
              </div>
              <button type="button" onClick={() => setIsOpen(false)} className="rounded-xl border border-[#704321] px-3 py-2 text-sm font-semibold text-[#f6e7d3]">
                Schließen
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-2 rounded-2xl border border-white/8 bg-black/20 p-3">
              <button type="button" onMouseDown={(event) => { event.preventDefault(); captureSelection(); handleFormat('bold'); }} className="rounded-lg border border-[#704321] px-3 py-2 text-sm font-semibold text-[#f3dfc4]">Fett</button>
              <button type="button" onMouseDown={(event) => { event.preventDefault(); captureSelection(); handleFormat('italic'); }} className="rounded-lg border border-[#704321] px-3 py-2 text-sm font-semibold text-[#f3dfc4]">Kursiv</button>
              <button type="button" onMouseDown={(event) => { event.preventDefault(); captureSelection(); handleFormat('underline'); }} className="rounded-lg border border-[#704321] px-3 py-2 text-sm font-semibold text-[#f3dfc4]">Unterstreichen</button>
              {allowLists ? (
                <button
                  type="button"
                  onMouseDown={(event) => { event.preventDefault(); captureSelection(); handleBulletList(); }}
                  title="Markierte Zeilen zu Aufzählungspunkten machen – nochmal klicken macht sie wieder zu Absätzen"
                  className="rounded-lg border border-[#704321] px-3 py-2 text-sm font-semibold text-[#f3dfc4]"
                >
                  • Aufzählung
                </button>
              ) : null}
              <select
                onFocus={captureSelection}
                onChange={(event) => {
                  handleStyleWrap({ fontFamily: event.target.value });
                  event.target.selectedIndex = 0;
                }}
                defaultValue=""
                className="rounded-lg border border-[#704321] bg-[#1a130f] px-3 py-2 text-sm text-[#f3dfc4]"
              >
                <option value="" disabled>Schriftart</option>
                {FONT_FAMILIES.map((fontFamily) => (
                  <option key={fontFamily.value} value={fontFamily.value}>{fontFamily.label}</option>
                ))}
              </select>
              <select
                onFocus={captureSelection}
                onChange={(event) => {
                  handleStyleWrap({ fontSize: event.target.value });
                  event.target.selectedIndex = 0;
                }}
                defaultValue=""
                className="rounded-lg border border-[#704321] bg-[#1a130f] px-3 py-2 text-sm text-[#f3dfc4]"
              >
                <option value="" disabled>Schriftgröße</option>
                {FONT_SIZES.map((fontSize) => (
                  <option key={fontSize} value={fontSize}>{fontSize}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 rounded-lg border border-[#704321] bg-[#1a130f] px-3 py-2 text-sm text-[#f3dfc4]">
                <span>Schriftfarbe</span>
                <input
                  type="color"
                  defaultValue={DEFAULT_TEXT_COLOR}
                  onMouseDown={captureSelection}
                  onFocus={captureSelection}
                  onChange={(event) => {
                    handleStyleWrap({ color: event.target.value });
                  }}
                  className="h-8 w-10 cursor-pointer rounded border border-[#704321] bg-transparent p-0"
                />
              </label>
            </div>

            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              onMouseUp={captureSelection}
              onKeyUp={captureSelection}
              onInput={captureSelection}
              onFocus={captureSelection}
              className={`mt-5 min-h-72 max-h-[60vh] overflow-y-auto rounded-[1.3rem] border border-white/10 bg-[#0f0b08] px-5 py-4 text-base leading-8 text-[#f5e7d5] outline-none${allowLists ? ' rich-text-lists' : ''}`}
            />

            <div className="mt-5 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setIsOpen(false)} className="rounded-xl border border-[#704321] px-4 py-2 text-sm font-semibold text-[#f3dfc4]">
                Abbrechen
              </button>
              <button type="button" onClick={save} disabled={isSaving} className="rounded-xl bg-[#ff8a28] px-4 py-2 text-sm font-black text-black disabled:opacity-60">
                {isSaving ? 'Speichert...' : 'Speichern'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      ) : null}
    </>
  );
}