'use client';

import { useEffect, useRef } from 'react';
import { createBoerseBoard } from './board';

// Grundgerüst der Festivalbörse. Die Inhalte rendert die portierte
// Vorlagenlogik (board.ts) per Hash-Navigation in #boerse-main.
export function BoerseApp() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    return createBoerseBoard(root);
  }, []);

  return (
    <div className="boerse-app" ref={rootRef}>
      <div className="boerse-bar">
        <a className="boerse-brand" href="#start">
          Festival<span className="accent">börse</span>
          <small>Headbang Handwerk e.V.</small>
        </a>
        <nav className="boerse-nav" aria-label="Börse">
          <a href="#jobs">Festivaljobs</a>
          <a href="#auftraege">Aufträge</a>
          <a href="#dienstleister">Dienstleister</a>
          <a href="#fachkraefte">Fachkräfte</a>
        </nav>
        <div className="boerse-account" id="boerse-account"></div>
      </div>
      <div id="boerse-main"></div>
      <dialog id="boerse-dialog" aria-labelledby="boerse-modal-title">
        <div className="modal-head">
          <h2 id="boerse-modal-title"></h2>
          <button className="close" type="button" aria-label="Schließen">
            ×
          </button>
        </div>
        <div id="boerse-modal-content"></div>
      </dialog>
      <div id="boerse-toast" role="status" hidden></div>
    </div>
  );
}
