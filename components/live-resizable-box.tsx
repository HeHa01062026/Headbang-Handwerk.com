'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { ResolvedLiveBoxStyle } from '@/lib/cms/live-editor';
import { useLiveLayoutSave } from './live-layout-save-context';

type LiveViewport = 'desktop' | 'mobile';

interface LiveResizableBoxProps {
  boxKey: string;
  className: string;
  children: ReactNode;
  initialStyle?: ResolvedLiveBoxStyle;
  isAdmin: boolean;
  /**
   * Standard seit 12/2026: Das Layout kommt aus dem Code. Die Box nimmt die volle Spaltenbreite ein,
   * ihre Höhe folgt dem Inhalt und sie steht dort, wo die Seite sie hinstellt. Im Live-Editor
   * gespeicherte Maße und Verschiebungen werden nicht angewendet – sie hatten auf fast jeder Seite
   * Inhalte abgeschnitten, Scrollbereiche in Karten erzeugt und Blöcke aus der Spalte geschoben
   * (die Werte passten nur zu der Fensterbreite, in der sie gezogen wurden).
   * Die folgenden Schalter geben einzelne Freiheiten gezielt wieder frei.
   */
  /** Gespeicherte Verschiebung anwenden und den „Bewegen“-Griff zeigen. */
  allowPosition?: boolean;
  /** Gespeicherte Höhe anwenden und den Größen-Griff zeigen. */
  applySavedHeight?: boolean;
  /** Mit applySavedHeight: Die gespeicherte Höhe gilt als Mindesthöhe, bei mehr Inhalt wächst die Box. */
  growWithContent?: boolean;
  /**
   * Volle Spaltenbreite: Gespeicherte Breite und horizontale Verschiebung werden ignoriert (Desktop und
   * Mobil), damit alle Bereiche bündig untereinander stehen. Beim nächsten Speichern werden alte
   * Breiten- und x-Werte aus den CMS-Daten entfernt. Nur für frei platzierbare Boxen abschalten.
   */
  lockHorizontal?: boolean;
  /**
   * In einem Grid oder einer Flex-Reihe die ganze Zelle füllen, damit nebeneinanderstehende Boxen
   * gleich hoch enden. Ohne den Schalter ist die Box nur so hoch wie ihr Inhalt.
   */
  fill?: boolean;
}

export function LiveResizableBox({ boxKey, className, children, initialStyle, isAdmin, allowPosition = false, applySavedHeight = false, growWithContent = false, lockHorizontal = true, fill = false }: LiveResizableBoxProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [viewport, setViewport] = useState<LiveViewport>('desktop');
  const [boxStyles, setBoxStyles] = useState<ResolvedLiveBoxStyle | undefined>(initialStyle);
  const [mobileOverflowCorrection, setMobileOverflowCorrection] = useState(0);
  const liveLayoutSave = useLiveLayoutSave();

  function getStorageKey(targetViewport: LiveViewport) {
    return targetViewport === 'mobile' ? `${boxKey}@mobile` : boxKey;
  }

  function updateViewportStyle(style: Partial<ResolvedLiveBoxStyle[LiveViewport]>, targetViewport: LiveViewport = viewport) {
    setBoxStyles((current) => ({
      ...current,
      [targetViewport]: {
        ...(current?.[targetViewport] || {}),
        ...style,
      },
    }));
  }

  function getViewportStyle(styles: ResolvedLiveBoxStyle | undefined, targetViewport: LiveViewport) {
    return targetViewport === 'mobile' ? styles?.mobile : styles?.desktop;
  }

  function buildResponsiveStyle(styles: ResolvedLiveBoxStyle | undefined) {
    const mobileStyle = styles?.mobile;
    const desktopStyle = styles?.desktop;

    const allowHorizontalPosition = allowPosition && !lockHorizontal;

    const nextStyle = {
      '--live-box-width-desktop': lockHorizontal ? '100%' : desktopStyle?.width ?? 'auto',
      '--live-box-height-desktop': applySavedHeight && !growWithContent ? desktopStyle?.height ?? 'auto' : 'auto',
      '--live-box-min-height-desktop': applySavedHeight ? desktopStyle?.minHeight ?? (growWithContent ? desktopStyle?.height : undefined) ?? 'auto' : 'auto',
      '--live-box-offset-x-desktop': allowHorizontalPosition ? desktopStyle?.x ?? '0px' : '0px',
      '--live-box-offset-y-desktop': allowPosition ? desktopStyle?.y ?? '0px' : '0px',
      '--live-box-width-mobile': lockHorizontal ? '100%' : mobileStyle?.width ?? '100%',
      '--live-box-height-mobile': applySavedHeight && !growWithContent ? mobileStyle?.height ?? 'auto' : 'auto',
      '--live-box-min-height-mobile': applySavedHeight ? mobileStyle?.minHeight ?? (growWithContent ? mobileStyle?.height : undefined) ?? 'auto' : 'auto',
      '--live-box-offset-x-mobile': allowHorizontalPosition ? mobileStyle?.x ?? '0px' : '0px',
      '--live-box-offset-y-mobile': allowPosition ? mobileStyle?.y ?? '0px' : '0px',
      '--live-box-overflow-x-correction': `${mobileOverflowCorrection}px`,
      maxWidth: growWithContent || viewport === 'mobile' ? '100%' : undefined,
      minWidth: growWithContent ? 'min(100%, 20rem)' : undefined,
    } as CSSProperties;

    return nextStyle;
  }

  function queueSave(rawStyle: { width?: string; height?: string; minHeight?: string; x?: string; y?: string }, targetViewport: LiveViewport) {
    const storageKey = getStorageKey(targetViewport);
    // Gesperrte Boxen speichern weder Breite noch x – der Server ersetzt den Stil komplett,
    // dadurch verschwinden auch alte Werte.
    const style = lockHorizontal ? { ...rawStyle, width: undefined, x: undefined } : rawStyle;

    if (liveLayoutSave) {
      liveLayoutSave.setPendingStyle(storageKey, style);
      return;
    }

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      await fetch('/api/cms/live-editor', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          kind: 'boxStyle',
          key: storageKey,
          style,
        }),
      });
    }, 350);
  }

  function constrainResizeWidth(width: number, minWidth: number) {
    if (!growWithContent || !ref.current?.parentElement) {
      return Math.max(minWidth, width);
    }

    const parent = ref.current.parentElement;
    const parentStyle = window.getComputedStyle(parent);
    const parentWidth = parent.clientWidth - Number.parseFloat(parentStyle.paddingLeft) - Number.parseFloat(parentStyle.paddingRight);
    return Math.min(parentWidth, Math.max(Math.min(320, parentWidth), width));
  }

  useEffect(() => {
    setBoxStyles(initialStyle);
  }, [initialStyle]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const updateViewport = () => {
      setViewport(mediaQuery.matches ? 'mobile' : 'desktop');
    };

    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);

    return () => {
      mediaQuery.removeEventListener('change', updateViewport);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (viewport !== 'mobile' || !ref.current) {
      setMobileOverflowCorrection(0);
      return;
    }

    const element = ref.current;
    const parent = element.parentElement;

    if (!parent) {
      setMobileOverflowCorrection(0);
      return;
    }

    const measure = () => {
      const boxRect = element.getBoundingClientRect();
      const parentRect = parent.getBoundingClientRect();
      let nextCorrection = 0;

      if (boxRect.right > parentRect.right) {
        nextCorrection = parentRect.right - boxRect.right;
      }

      if (boxRect.left + nextCorrection < parentRect.left) {
        nextCorrection += parentRect.left - (boxRect.left + nextCorrection);
      }

      setMobileOverflowCorrection((current) => (current === nextCorrection ? current : nextCorrection));
    };

    const frameId = window.requestAnimationFrame(measure);
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(element);
    resizeObserver.observe(parent);
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [boxStyles, viewport]);

  function getCurrentOffsets(style: ResolvedLiveBoxStyle[LiveViewport] | undefined) {
    const left = typeof style?.x === 'string' ? Number.parseFloat(style.x) || 0 : 0;
    const top = typeof style?.y === 'string' ? Number.parseFloat(style.y) || 0 : 0;

    if (left || top) {
      return { x: left, y: top };
    }

    const transform = '';
    const match = transform.match(/translate\(([^,]+),\s*([^\)]+)\)/);

    return {
      x: match ? Number.parseFloat(match[1]) || 0 : 0,
      y: match ? Number.parseFloat(match[2]) || 0 : 0,
    };
  }

  function handleMoveStart(event: React.PointerEvent<HTMLButtonElement>) {
    if (!isAdmin || !ref.current || !allowPosition || viewport === 'mobile') {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    document.body.style.userSelect = 'none';
    event.currentTarget.setPointerCapture(event.pointerId);

    const startX = event.clientX;
    const startY = event.clientY;
    const activeViewport = viewport;
    const { x: initialX, y: initialY } = getCurrentOffsets(getViewportStyle(boxStyles, activeViewport));

    function handlePointerMove(moveEvent: PointerEvent) {
      const nextX = initialX + (moveEvent.clientX - startX);
      const nextY = initialY + (moveEvent.clientY - startY);

      updateViewportStyle(
        {
          x: `${Math.round(nextX)}px`,
          y: `${Math.round(nextY)}px`,
        },
        activeViewport
      );
    }

    function finishDrag(endClientX: number, endClientY: number) {
      const nextX = initialX + (endClientX - startX);
      const nextY = initialY + (endClientY - startY);
      document.body.style.userSelect = '';

      queueSave({
        width: getViewportStyle(boxStyles, activeViewport)?.width,
        height: getViewportStyle(boxStyles, activeViewport)?.height,
        minHeight: getViewportStyle(boxStyles, activeViewport)?.minHeight,
        x: `${Math.round(nextX)}px`,
        y: `${Math.round(nextY)}px`,
      }, activeViewport);

      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    }

    function handlePointerUp(upEvent: PointerEvent) {
      finishDrag(upEvent.clientX, upEvent.clientY);
    }

    function handlePointerCancel() {
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  }

  function handleResizeStart(event: React.PointerEvent<HTMLButtonElement>) {
    if (!isAdmin || !ref.current || !applySavedHeight) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    document.body.style.userSelect = 'none';
    event.currentTarget.setPointerCapture(event.pointerId);

    const startX = event.clientX;
    const startY = event.clientY;
    const rect = ref.current.getBoundingClientRect();
    const startWidth = rect.width;
    const startHeight = rect.height;
    const activeViewport = viewport;
    const minWidth = activeViewport === 'mobile' ? 96 : 180;
    const minHeight = activeViewport === 'mobile' ? 72 : 120;
    const currentStyle = getViewportStyle(boxStyles, activeViewport);
    const currentX = currentStyle?.x;
    const currentY = currentStyle?.y;

    function handlePointerMove(moveEvent: PointerEvent) {
      const nextWidth = constrainResizeWidth(startWidth + (moveEvent.clientX - startX), minWidth);
      const nextHeight = Math.max(minHeight, startHeight + (moveEvent.clientY - startY));

      updateViewportStyle(
        {
          width: `${Math.round(nextWidth)}px`,
          height: `${Math.round(nextHeight)}px`,
          minHeight: `${Math.round(nextHeight)}px`,
        },
        activeViewport
      );
    }

    function finishResize(endClientX: number, endClientY: number) {
      const nextWidth = constrainResizeWidth(startWidth + (endClientX - startX), minWidth);
      const nextHeight = Math.max(minHeight, startHeight + (endClientY - startY));
      document.body.style.userSelect = '';

      queueSave({
        width: `${Math.round(nextWidth)}px`,
        height: `${Math.round(nextHeight)}px`,
        minHeight: `${Math.round(nextHeight)}px`,
        x: currentX,
        y: currentY,
      }, activeViewport);

      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    }

    function handlePointerUp(upEvent: PointerEvent) {
      finishResize(upEvent.clientX, upEvent.clientY);
    }

    function handlePointerCancel() {
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  }

  function handleWidthResizeStart(event: React.PointerEvent<HTMLButtonElement>) {
    if (!isAdmin || !ref.current || viewport === 'mobile' || !applySavedHeight) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    document.body.style.userSelect = 'none';
    event.currentTarget.setPointerCapture(event.pointerId);

    const startX = event.clientX;
    const startY = event.clientY;
    const rect = ref.current.getBoundingClientRect();
    const startWidth = rect.width;
    const startHeight = rect.height;
    const activeViewport = viewport;
    const minWidth = 180;
    const minHeight = 120;
    const currentStyle = getViewportStyle(boxStyles, activeViewport);
    const currentX = currentStyle?.x;
    const currentY = currentStyle?.y;

    function handlePointerMove(moveEvent: PointerEvent) {
      const nextWidth = constrainResizeWidth(startWidth + (moveEvent.clientX - startX), minWidth);
      const nextHeight = Math.max(minHeight, startHeight + (moveEvent.clientY - startY));

      updateViewportStyle(
        {
          width: `${Math.round(nextWidth)}px`,
          height: `${Math.round(nextHeight)}px`,
          minHeight: `${Math.round(nextHeight)}px`,
        },
        activeViewport
      );
    }

    function finishResize(endClientX: number, endClientY: number) {
      const nextWidth = constrainResizeWidth(startWidth + (endClientX - startX), minWidth);
      const nextHeight = Math.max(minHeight, startHeight + (endClientY - startY));
      document.body.style.userSelect = '';

      queueSave(
        {
          width: `${Math.round(nextWidth)}px`,
          height: `${Math.round(nextHeight)}px`,
          minHeight: `${Math.round(nextHeight)}px`,
          x: currentX,
          y: currentY,
        },
        activeViewport
      );

      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    }

    function handlePointerUp(upEvent: PointerEvent) {
      finishResize(upEvent.clientX, upEvent.clientY);
    }

    function handlePointerCancel() {
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  }

  return (
    <div
      ref={ref}
      className={`live-resizable-box relative mx-auto w-full min-h-0 min-w-0 ${fill ? 'self-stretch' : 'self-start'} justify-self-stretch${growWithContent ? ' flex flex-col' : ''}`}
      style={buildResponsiveStyle(boxStyles)}
      // Hinweis nur, wenn die Box überhaupt Griffe hat – sonst wäre er auf jeder Box ein falsches Versprechen.
      title={
        isAdmin && (applySavedHeight || allowPosition)
          ? [
              'Klick zum Bearbeiten',
              applySavedHeight ? (lockHorizontal ? 'unten rechts Höhe ändern (Breite folgt der Spalte)' : 'unten rechts Größe ändern') : null,
              allowPosition ? (lockHorizontal ? 'oben mittig nach oben/unten verschieben' : 'oben mittig verschieben') : null,
            ].filter(Boolean).join(', ')
          : undefined
      }
    >
      {isAdmin && allowPosition ? (
        <button
          type="button"
          onPointerDown={handleMoveStart}
          className="absolute left-1/2 top-0 z-20 inline-flex -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-start justify-start active:cursor-grabbing"
        >
          <span className="rounded-full border border-[#ff9d3c]/70 bg-[#1a110b] px-2 py-1 text-[0.65rem] font-black uppercase tracking-[0.16em] text-[#ffcf98] shadow-[0_12px_30px_rgba(0,0,0,0.28)]">
            Bewegen
          </span>
        </button>
      ) : null}
      <div className={`relative ${growWithContent ? 'flex-1' : 'h-full'} w-full overflow-x-clip ${className}`}>
        {children}
      </div>
      {isAdmin && applySavedHeight && !lockHorizontal ? (
        <button
          type="button"
          onPointerDown={handleWidthResizeStart}
          aria-label="Breite und Höhe ändern"
          className="absolute bottom-3 left-1/2 z-20 hidden h-6 w-14 -translate-x-1/2 cursor-nwse-resize rounded-full border border-[#ff9d3c]/60 bg-[#1a110b]/90 md:block"
        >
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 bg-[#ffcf98]" />
        </button>
      ) : null}
      {isAdmin && applySavedHeight ? (
        <button
          type="button"
          onPointerDown={handleResizeStart}
          aria-label="Größe ändern"
          className="absolute bottom-4 right-4 z-20 h-8 w-8 cursor-se-resize touch-none rounded-md border border-[#ff9d3c]/45 bg-[#1a110b]/92 shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
        >
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 h-4 w-4 border-b-2 border-r-2 border-[#ff9d3c]/80" />
        </button>
      ) : null}
    </div>
  );
}