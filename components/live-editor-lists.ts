// Aufzählungen im Live-Editor ein- und ausschalten.
//
// Bewusst ohne document.execCommand('insertUnorderedList'): Chrome legt die Liste damit in den
// umgebenden Absatz (<p><ul>…</ul></p>). Das ist kein gültiges HTML – beim Neuladen schließt der
// Parser den Absatz vor der Liste und lässt leere Absätze mit Abstand zurück. Beim Ausschalten macht
// Chrome lose Zeilen mit <br> statt Absätzen daraus, Firefox und Safari verhalten sich wieder anders.
// Diese Umsetzung liefert in jedem Browser dieselbe Struktur: Absätze <p> und Listen <ul><li>
// nebeneinander auf oberster Ebene des Editors.

type ListElement = HTMLUListElement | HTMLOListElement;

function isList(node: Node): node is ListElement {
  return node instanceof HTMLUListElement || node instanceof HTMLOListElement;
}

function isBlock(node: Node): node is HTMLElement {
  return node instanceof HTMLParagraphElement || node instanceof HTMLDivElement;
}

function isWhitespaceText(node: Node) {
  return node.nodeType === Node.TEXT_NODE && !(node.textContent || '').trim();
}

// Leere Absätze und Punkte brauchen ein <br>, sonst kann man den Cursor nicht hineinsetzen.
function keepEditable(element: HTMLElement) {
  if (!(element.textContent || '').trim() && !element.querySelector('br, img')) {
    element.append(document.createElement('br'));
  }
}

// Gehört der Knoten zur Auswahl? Ein Auswahlende ganz am Anfang des nächsten Absatzes (etwa nach
// Dreifachklick) zählt nicht, sonst würde dieser Absatz ungewollt mit umgewandelt.
function isTouchedBySelection(range: Range, node: Node) {
  if (!range.intersectsNode(node)) {
    return false;
  }

  if (range.collapsed || !(node.textContent || '').trim()) {
    return true;
  }

  const part = document.createRange();
  part.selectNodeContents(node);

  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) {
    part.setStart(range.startContainer, range.startOffset);
  }

  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) {
    part.setEnd(range.endContainer, range.endOffset);
  }

  return part.toString().length > 0;
}

function selectElements(first: HTMLElement | undefined, last: HTMLElement | undefined) {
  const selection = window.getSelection();

  if (!selection || !first || !last) {
    return;
  }

  const range = document.createRange();
  range.setStart(first, 0);
  range.setEnd(last, last.childNodes.length);
  selection.removeAllRanges();
  selection.addRange(range);
}

function mergeWithNeighbourLists(list: ListElement) {
  let merged = list;
  let previous = merged.previousSibling;

  while (previous && isWhitespaceText(previous)) {
    previous = previous.previousSibling;
  }

  if (previous instanceof HTMLUListElement) {
    previous.append(...Array.from(merged.children));
    merged.remove();
    merged = previous;
  }

  let next = merged.nextSibling;

  while (next && isWhitespaceText(next)) {
    next = next.nextSibling;
  }

  if (next instanceof HTMLUListElement) {
    merged.append(...Array.from(next.children));
    next.remove();
  }
}

function listToParagraphs(range: Range, lists: ListElement[]) {
  const paragraphs: HTMLElement[] = [];
  const plan = lists.map((list) => ({
    list,
    items: Array.from(list.children).map((item) => ({ item: item as HTMLElement, selected: isTouchedBySelection(range, item) })),
  }));

  for (const { list, items } of plan) {
    const parts: Node[] = [];
    let rest: HTMLElement | null = null;

    for (const { item, selected } of items) {
      if (selected) {
        rest = null;
        const paragraph = document.createElement('p');
        paragraph.append(...Array.from(item.childNodes));
        keepEditable(paragraph);
        parts.push(paragraph);
        paragraphs.push(paragraph);
      } else {
        if (!rest) {
          rest = list.cloneNode(false) as HTMLElement;
          parts.push(rest);
        }

        rest.append(item);
      }
    }

    list.replaceWith(...parts);
  }

  selectElements(paragraphs[0], paragraphs[paragraphs.length - 1]);
}

function nodesToList(nodes: ChildNode[]) {
  const list = document.createElement('ul');
  const items: HTMLElement[] = [];
  let line: Node[] = [];

  const addItem = (content: Node[]) => {
    const item = document.createElement('li');
    item.append(...content);
    keepEditable(item);
    list.append(item);
    items.push(item);
  };

  // Lose Textstücke auf oberster Ebene: jede mit <br> getrennte Zeile wird ein eigener Punkt.
  const flushLine = () => {
    if (line.some((node) => !isWhitespaceText(node))) {
      addItem(line);
    } else {
      line.forEach((node) => node.parentNode?.removeChild(node));
    }

    line = [];
  };

  nodes[0].before(list);

  for (const node of nodes) {
    if (isList(node)) {
      flushLine();
      const existingItems = Array.from(node.children) as HTMLElement[];
      list.append(...existingItems);
      items.push(...existingItems);
      node.remove();
    } else if (isBlock(node)) {
      flushLine();
      addItem(Array.from(node.childNodes));
      node.remove();
    } else if (node instanceof HTMLBRElement) {
      flushLine();
      node.remove();
    } else {
      line.push(node);
    }
  }

  flushLine();
  const first = items[0];
  const last = items[items.length - 1];

  if (!list.children.length) {
    list.remove();
    return;
  }

  mergeWithNeighbourLists(list);
  selectElements(first, last);
}

/**
 * Schaltet die Aufzählung für die markierten Absätze um (wie der Listen-Button in Word): Stehen alle
 * markierten Zeilen schon in einer Liste, werden die markierten Punkte wieder zu Absätzen. Sonst
 * werden alle markierten Absätze zu Punkten einer Liste. Ohne Markierung gilt die Zeile mit dem Cursor.
 */
export function toggleBulletList(editor: HTMLElement, range: Range) {
  if (!editor.contains(range.commonAncestorContainer)) {
    return;
  }

  const touched = Array.from(editor.childNodes).filter((node) => isTouchedBySelection(range, node));
  const relevant = touched.filter((node) => !isWhitespaceText(node));

  if (!relevant.length) {
    return;
  }

  if (relevant.every(isList)) {
    listToParagraphs(range, relevant as ListElement[]);
    return;
  }

  nodesToList(touched);
}
