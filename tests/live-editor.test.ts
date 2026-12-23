import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLiveHtml, sanitizeLiveEditorHtml, trimLiveHtml } from '@/lib/cms/live-editor';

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

test('Ein nur aus Leerbloecken bestehender Text faellt auf den Standardtext zurueck', () => {
  const liveEditor = { richText: { 'a.b': '<div><br></div>' }, boxStyles: {} };

  assert.equal(resolveLiveHtml(liveEditor, 'a.b', 'Standard'), 'Standard');
});
