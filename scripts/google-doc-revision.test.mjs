import assert from 'node:assert/strict';
import test from 'node:test';
import { hasDocumentRevisionChanged } from './google-doc-revision.mjs';

test('treats a first-seen document revision as changed', () => {
  assert.equal(hasDocumentRevisionChanged(null, 'revision-1'), true);
});

test('skips unchanged document revisions', () => {
  assert.equal(hasDocumentRevisionChanged('revision-1', 'revision-1'), false);
});

test('detects an updated document revision', () => {
  assert.equal(hasDocumentRevisionChanged('revision-1', 'revision-2'), true);
});

test('rejects a missing document revision', () => {
  assert.throws(
    () => hasDocumentRevisionChanged('revision-1', ''),
    /did not return a document revision ID/,
  );
});
