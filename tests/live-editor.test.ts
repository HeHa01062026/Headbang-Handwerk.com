import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLiveHtml, resolveLiveRichHtml, sanitizeLiveEditorHtml, trimLiveHtml } from '@/lib/cms/live-editor';

test('Live-Editor behaelt Aufzaehlungen beim Speichern', () => {
  const html = '<p>Dazu gehoeren:</p><ul><li>Mitmachstaende</li><li><b>Handwerk</b> zum Anfassen</li></ul><ol><li>Erstens</li></ol><p>Danach</p>';

  assert.equal(sanitizeLiveEditorHtml(html), html);
});

test('Live-Editor entfernt weiterhin nicht erlaubte Tags und Event-Handler, auch an Listen', () => {
  const html = '<ul onclick="alert(1)"><li onmouseover="alert(2)">Punkt <a href="https://example.com">Link</a><img src="x" onerror="alert(3)"></li></ul><script>alert(4)</script>';

  assert.equal(sanitizeLiveEditorHtml(html), '<ul><li>Punkt Link</li></ul>alert(4)');
});

test('Live-Editor verwechselt Listen-Tags nicht mit aehnlich beginnenden Tags', () => {
  assert.equal(sanitizeLiveEditorHtml('<link rel="stylesheet" href="x"><object></object><p>Text</p>'), '<p>Text</p>');
});

test('Anzeige entfernt leere Bloecke am Rand und doppelte Leerzeilen, laesst den Inhalt aber stehen', () => {
  assert.equal(trimLiveHtml('<div>Text&nbsp;</div><div><br></div><div></div>'), '<div>Text</div>');
  assert.equal(trimLiveHtml('<p class="mb-6"><br></p><p class="mb-6">Titel</p>\n<p>Absatz</p>'), '<p class="mb-6">Titel</p>\n<p>Absatz</p>');
  assert.equal(trimLiveHtml('Einleitung<div><br></div><div><br></div><div>Zweiter Absatz</div>'), 'Einleitung<div><br></div><div>Zweiter Absatz</div>');
  assert.equal(trimLiveHtml('<b>Fett</b><br><br>Weiter<br>'), '<b>Fett</b><br><br>Weiter');
  assert.equal(trimLiveHtml('<br>'), '');
});

test('Ein bewusst geleerter Text bleibt leer, nur ein nie gespeicherter fällt auf den Standardtext zurück', () => {
  const liveEditor = {
    richText: {
      'a.leer': '<div><br></div>',
      'a.unsichtbar': '<p class="mb-3"></p><span style="font-family: Georgia"><p><br></p></span><p><span></span></p>',
      'a.nichts': '',
    },
    boxStyles: {},
  };

  assert.equal(resolveLiveHtml(liveEditor, 'a.leer', 'Standard'), '');
  assert.equal(resolveLiveRichHtml(liveEditor, 'a.unsichtbar', '<p>Standard</p>'), '');
  assert.equal(resolveLiveHtml(liveEditor, 'a.nichts', 'Standard'), 'Standard');
  assert.equal(resolveLiveHtml(liveEditor, 'a.fehlt', 'Standard'), 'Standard');
  assert.equal(resolveLiveHtml(undefined, 'a.fehlt', 'Standard'), 'Standard');
});

test('Anzeige streicht mitkopierte Leerzeichen am Anfang eines Absatzes', () => {
  assert.equal(trimLiveHtml('<p class="MsoNormal">&nbsp;1. Verantwortlicher</p><p> Text</p><ul><li>&nbsp; Punkt</li></ul>'), '<p class="MsoNormal">1. Verantwortlicher</p><p>Text</p><ul><li>Punkt</li></ul>');
});

test('Aus Word oder Outlook eingefügte Schriftangaben werden beim Speichern und bei der Anzeige entfernt', () => {
  const pasted = '<p class="x_MsoNormal" style="font-size: 11pt; font-family: Aptos, sans-serif; font-style: normal; font-weight: 400"><b>Angaben</b></p><p><span style="font-family: Aptos, sans-serif; font-size: 14.6667px">E-Mail:</span> info</p>';
  const cleaned = '<p class="x_MsoNormal"><b>Angaben</b></p><p><span>E-Mail:</span> info</p>';

  assert.equal(sanitizeLiveEditorHtml(pasted), cleaned);
  assert.equal(resolveLiveRichHtml({ richText: { 'a.b': pasted }, boxStyles: {} }, 'a.b', ''), cleaned);
});

test('Schriftarten und -größen aus der Werkzeugleiste des Editors bleiben erhalten', () => {
  assert.equal(sanitizeLiveEditorHtml('<span style="font-size: 18px">Groß</span>'), '<span style="font-size: 18px">Groß</span>');
  assert.equal(sanitizeLiveEditorHtml('<span style="font-family: Georgia;">Serif</span>'), '<span style="font-family: Georgia">Serif</span>');
  assert.equal(sanitizeLiveEditorHtml('<span style="font-family: &quot;Exo 2&quot;;">Exo</span>'), `<span style="font-family: 'Exo 2'">Exo</span>`);
  assert.equal(sanitizeLiveEditorHtml('<span style="font-weight: 700; color: red">Fett</span>'), '<span style="font-weight: 700">Fett</span>');
});
