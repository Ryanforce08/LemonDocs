import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { GoogleAuth } from 'google-auth-library';
import { createGoogleDocTabs } from './google-doc-tab-tree.mjs';
import { convertGoogleDocHtml } from './google-doc-html.mjs';

const documentId = '1R1qcmYPLhCF-slgzY-ULyEv7eStaylKIIohzieLoqso';
const docsDirectory = resolve('src/content/docs');
const generatedImagesDirectory = resolve('public/images/google-doc');

async function getGoogleDocsAccessToken() {
  let credentialsJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!credentialsJson) {
    try {
      credentialsJson = await readFile(
        resolve('GOOGLE_SERVICE_ACCOUNT_JSON.json'),
        'utf8',
      );
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  if (!credentialsJson) {
    throw new Error(
      'Automatic Google Docs tab discovery requires GOOGLE_SERVICE_ACCOUNT_JSON. Set it as a GitHub Actions secret or provide GOOGLE_SERVICE_ACCOUNT_JSON.json locally.',
    );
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
  return token;
}

async function fetchGoogleDocsTabs() {
  const accessToken = await getGoogleDocsAccessToken();
  const url = new URL(
    `https://docs.googleapis.com/v1/documents/${documentId}`,
  );
  url.searchParams.set('includeTabsContent', 'true');
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(
      `Google Docs API request failed: ${response.status}. Confirm the service account can view the document.`,
    );
  }

  const document = await response.json();
  return document.tabs;
}

async function fetchTabMarkdown(tab) {
  const exportUrl = new URL(
    `https://docs.google.com/document/d/${documentId}/export`,
  );
  exportUrl.searchParams.set('format', 'html');
  exportUrl.searchParams.set('tab', tab.id);

  const response = await fetch(exportUrl);
  if (!response.ok) {
    throw new Error(
      `Google Docs export failed for "${tab.title}": ${response.status} ${response.statusText}`,
    );
  }

  const html = await response.text();
  const body = html.match(/<body(?:\s[^>]*)?>([\s\S]*?)<\/body>/i);
  if (!body || /accounts\.google\.com|Sign in - Google Accounts/i.test(html)) {
    throw new Error(`Google Docs did not return an accessible "${tab.title}" tab.`);
  }

  const { markdown: convertedMarkdown, assets } = await convertGoogleDocHtml(
    body[1],
    tab.slug,
  );
  let markdown = convertedMarkdown;

  const titleHeading = new RegExp(
    `^#{1,6}\\s+${tab.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`,
    'm',
  );
  markdown = markdown.replace(titleHeading, '').trim();
  return { markdown, assets };
}

async function collectPages(tabs) {
  const pages = [];

  for (const tab of tabs) {
    const { markdown, assets } = await fetchTabMarkdown(tab);
    pages.push({
      file: tab.file,
      title: tab.title,
      content: markdown || 'This tab is currently empty in the Google Doc.',
      assets,
    });

    if (tab.children) {
      pages.push(...(await collectPages(tab.children)));
    }
  }

  return pages;
}

async function removeGeneratedMarkdown(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      await removeGeneratedMarkdown(path);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      await unlink(path);
    }
  }
}

async function removeGeneratedImages(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      await removeGeneratedImages(path);
    } else if (entry.isFile()) {
      await unlink(path);
    }
  }
}

const apiTabs = await fetchGoogleDocsTabs();
const googleDocTabs = createGoogleDocTabs(apiTabs);
const pages = await collectPages(googleDocTabs);
await writeFile(
  resolve('google-doc-tabs.generated.json'),
  JSON.stringify(googleDocTabs, null, 2),
  'utf8',
);
await mkdir(docsDirectory, { recursive: true });
await mkdir(generatedImagesDirectory, { recursive: true });
await removeGeneratedMarkdown(docsDirectory);
await removeGeneratedImages(generatedImagesDirectory);

for (const page of pages) {
  const outputPath = resolve(docsDirectory, page.file);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(
    outputPath,
    `---
title: ${JSON.stringify(page.title)}
description: ${JSON.stringify(page.title)}
---

${page.content}
`,
    'utf8',
  );
  for (const asset of page.assets) {
    const outputPath = resolve('public', ...asset.path.split('/'));
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, asset.contents);
  }
}

console.log(`Discovered and synced ${pages.length} Google Docs tabs.`);
