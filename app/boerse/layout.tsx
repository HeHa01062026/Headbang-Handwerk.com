import type { ReactNode } from 'react';
import './boerse.css';

// Eigenständiges Layout der Festivalbörse: bewusst ohne Vereinsnavigation und
// Vereinsfooter (EditablePageShell). Die Börse bringt ihren eigenen Header
// (siehe boerse-app.tsx) und einen schlanken Börsenfooter mit. Farben und
// Schriften kommen weiterhin aus dem Root-Layout (globals.css, Cinzel/Exo 2).
export default function BoerseLayout({ children }: { children: ReactNode }) {
  const year = new Date().getFullYear();

  return (
    <>
      <main className="min-h-screen w-full pt-6 pb-16">
        <div className="site-shell">{children}</div>
      </main>
      <footer className="boerse-footer">
        <div className="site-shell boerse-footer-inner">
          <p>© {year} Headbang Handwerk e.V. · Festivalbörse</p>
          <nav aria-label="Börsenfooter">
            <a href="https://www.headbang-handwerk.com/">Zur Vereinswebsite</a>
            <a href="/impressum">Impressum</a>
            <a href="/datenschutz">Datenschutz</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
