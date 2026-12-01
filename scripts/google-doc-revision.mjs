export function hasDocumentRevisionChanged(previousRevision, currentRevision) {
  if (typeof currentRevision !== 'string' || !currentRevision) {
    throw new Error('Google Docs API did not return a document revision ID.');
  }
  return previousRevision !== currentRevision;
}
