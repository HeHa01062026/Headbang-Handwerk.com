'use client';

import { useEffect, useRef } from 'react';
import headbangLogo from '../../Headbang Handwerk e.V. Logo Final PNG.png';
import { createBoerseBoard } from './board';

// Grundgerüst der Festivalbörse. Die Inhalte rendert die portierte
// Vorlagenlogik (board.ts) per Hash-Navigation in #boerse-main. Der eigene
// Börsen-Header ersetzt die Vereinsnavigation; der Button „Zur
// Vereinswebsite“ führt im selben Tab zurück zur Vereinsseite.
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
          <img className="boerse-logo" src={headbangLogo.src} alt="Headbang Handwerk e.V. Logo" />
          <span>
            Festival<span className="accent">börse</span>
            <small>Headbang Handwerk e.V.</small>
          </span>
        </a>
        <nav className="boerse-nav" aria-label="Börse">
          <a href="#jobs">Festivaljobs</a>
          <a href="#auftraege">Aufträge</a>
          <a href="#dienstleister">Dienstleister</a>
          <a href="#fachkraefte">Fachkräfte</a>
        </nav>
        <div className="boerse-bar-actions">
          <a className="btn boerse-home-link" href="https://www.headbang-handwerk.com/">
            Zur Vereinswebsite
          </a>
          <div className="boerse-account" id="boerse-account"></div>
        </div>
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
