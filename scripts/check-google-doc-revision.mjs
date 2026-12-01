import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { GoogleAuth } from 'google-auth-library';
import { hasDocumentRevisionChanged } from './google-doc-revision.mjs';

const documentId = '1R1qcmYPLhCF-slgzY-ULyEv7eStaylKIIohzieLoqso';
const credentialsJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
const revisionFile = process.env.DOC_REVISION_CACHE_FILE;
const githubOutput = process.env.GITHUB_OUTPUT;

if (!credentialsJson) {
  throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is required for revision checks.');
}
if (!revisionFile || !githubOutput) {
  throw new Error('GitHub revision-check output paths are not configured.');
}

let credentials;
try {
  credentials = JSON.parse(credentialsJson);
} catch {
  throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON must contain valid JSON.');
}
if (
  !credentials ||
  typeof credentials !== 'object' ||
  !credentials.client_email ||
  !credentials.private_key
) {
  throw new Error(
    'GOOGLE_SERVICE_ACCOUNT_JSON must include client_email and private_key.',
  );
}

const auth = new GoogleAuth({
  credentials,
  scopes: ['https://www.googleapis.com/auth/documents.readonly'],
});
const client = await auth.getClient();
const { token } = await client.getAccessToken();
if (!token) {
  throw new Error('Google OAuth response did not include an access token.');
}

const url = new URL(
  `https://docs.googleapis.com/v1/documents/${documentId}`,
);
url.searchParams.set('fields', 'revisionId');
const response = await fetch(url, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!response.ok) {
  throw new Error(`Google Docs revision check failed: ${response.status}.`);
}

const document = await response.json();
const currentRevision = document.revisionId;
let previousRevision = null;
try {
  previousRevision = (await readFile(revisionFile, 'utf8')).trim() || null;
} catch (error) {
  if (error.code !== 'ENOENT') {
    throw error;
  }
}

const changed = hasDocumentRevisionChanged(
  previousRevision,
  currentRevision,
);
await mkdir(dirname(revisionFile), { recursive: true });
await writeFile(revisionFile, `${currentRevision}\n`, 'utf8');
await appendFile(
  githubOutput,
  `revision=${currentRevision}\nchanged=${changed}\n`,
  'utf8',
);
console.log(`Google Doc revision ${changed ? 'changed' : 'unchanged'}.`);
