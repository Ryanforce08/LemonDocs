import assert from 'node:assert/strict';
import test from 'node:test';
import { convertGoogleDocHtml } from './google-doc-html.mjs';
import { prepareGoogleDocImages } from './google-doc-images.mjs';

test('converts an exported image tag into a locally hosted Markdown image', async () => {
  const result = await convertGoogleDocHtml(
    '<p>Diagram</p><img src="https://lh3.googleusercontent.com/image" alt="Robot">',
    'new-member-information',
    async () =>
      new Response(Buffer.from('image bytes'), {
        headers: { 'content-type': 'image/png' },
      }),
  );

  assert.match(
    result.markdown,
    /<img src="\.\.\/images\/google-doc\/new-member-information\/image-1\.png" alt="Robot" loading="lazy" \/>/,
  );
  assert.equal(result.assets.length, 1);
});

test('downloads Google-hosted images and uses page-relative asset links', async () => {
  const result = await prepareGoogleDocImages(
    [{ src: 'https://lh3.googleusercontent.com/image', alt: 'Team [logo]' }],
    'build-team/software/page',
    async () =>
      new Response(Buffer.from('image bytes'), {
        headers: { 'content-type': 'image/png' },
      }),
  );

  assert.equal(
    result.assets[0].path,
    'images/google-doc/build-team/software/page/image-1.png',
  );
  assert.deepEqual(result.assets[0].contents, Buffer.from('image bytes'));
  assert.deepEqual(result.htmlImages, [
    '<img src="../../../images/google-doc/build-team/software/page/image-1.png" alt="Team [logo]" loading="lazy" />',
  ]);
});

test('stores base64 data images without making a network request', async () => {
  const result = await prepareGoogleDocImages(
    [
      {
        src: `data:image/jpeg;base64,${Buffer.from('inline image').toString('base64')}`,
        alt: 'Inline',
      },
    ],
    'index',
    async () => {
      throw new Error('Data images should not be fetched.');
    },
  );

  assert.equal(result.assets[0].path, 'images/google-doc/index/image-1.jpg');
  assert.deepEqual(result.assets[0].contents, Buffer.from('inline image'));
  assert.equal(
    result.htmlImages[0],
    '<img src="images/google-doc/index/image-1.jpg" alt="Inline" loading="lazy" />',
  );
});

test('rejects non-Google image URLs and redirects outside Google hosts', async () => {
  await assert.rejects(
    prepareGoogleDocImages(
      [{ src: 'https://example.com/image.png' }],
      'index',
      async () => {
        throw new Error('Unapproved hosts must not be fetched.');
      },
    ),
    /outside Google-hosted media/,
  );

  let requests = 0;
  await assert.rejects(
    prepareGoogleDocImages(
      [{ src: 'https://drive.google.com/image' }],
      'index',
      async () => {
        requests += 1;
        return new Response(null, {
          status: 302,
          headers: { location: 'https://example.com/image.png' },
        });
      },
    ),
    /outside Google-hosted media/,
  );
  assert.equal(requests, 1);
});
