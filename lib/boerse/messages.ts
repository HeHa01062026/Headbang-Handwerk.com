// Ungelesen-Status des Börsenpostfachs. Eine Unterhaltung gilt als ungelesen,
// wenn die letzte Nachricht von der Gegenseite stammt und neuer ist als der
// eigene Zuletzt-gelesen-Zeitpunkt (readAt). Eigene gesendete Nachrichten
// lösen den Status nicht aus.
import type { BoerseThread } from './types';

const seconds = (value?: { seconds?: number } | null) => value?.seconds ?? 0;

export function isThreadUnread(thread: BoerseThread, userId: string): boolean {
  if (!userId) return false;
  // Absender der letzten Nachricht: lastFrom (Antwort) oder from (Erstnachricht).
  const lastFrom = thread.lastFrom || thread.from;
  if (lastFrom === userId) return false;
  // Noch nicht aufgelöste Serverzeitstempel (null) zählen nicht als ungelesen;
  // der nächste Snapshot liefert den endgültigen Zeitpunkt.
  const last = seconds(thread.lastMessageAt) || seconds(thread.createdAt);
  if (!last) return false;
  return seconds(thread.readAt?.[userId]) < last;
}

export const unreadThreadIds = (threads: BoerseThread[], userId: string): string[] =>
  threads.filter((thread) => isThreadUnread(thread, userId)).map((thread) => thread.id);
