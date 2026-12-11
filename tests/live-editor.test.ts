import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeLiveEditorHtml } from '@/lib/cms/live-editor';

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
