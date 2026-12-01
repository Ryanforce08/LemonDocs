const imageExtensions = new Map([
  ['image/avif', 'avif'],
  ['image/gif', 'gif'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/svg+xml', 'svg'],
  ['image/webp', 'webp'],
]);
const allowedHosts = [
  'docs.google.com',
  'drive.google.com',
  'google.com',
  'googleusercontent.com',
];
const maximumImageBytes = 20 * 1024 * 1024;

function validateImageUrl(value, base) {
  let url;
  try {
    url = new URL(value, base);
  } catch {
    throw new Error('Google Docs export returned an invalid image URL.');
  }

  const hostAllowed = allowedHosts.some(
    (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
  );
  if (
    url.protocol !== 'https:' ||
    !hostAllowed ||
    url.username ||
    url.password
  ) {
    throw new Error(
      'Google Docs export returned an image URL outside Google-hosted media.',
    );
  }
  return url;
}

async function fetchGoogleImage(source, fetchImpl) {
  let url = validateImageUrl(source, 'https://docs.google.com/');

  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const response = await fetchImpl(url, { redirect: 'manual' });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || redirects === 5) {
        throw new Error('Google image download exceeded the redirect limit.');
      }
      url = validateImageUrl(location, url);
      continue;
    }

    if (!response.ok) {
      throw new Error(`Google image download failed: ${response.status}.`);
    }

    return response;
  }

  throw new Error('Google image download exceeded the redirect limit.');
}

function parseDataImage(source) {
  const match = source.match(/^data:(image\/[^;,]+);base64,([a-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Google Docs export returned an unsupported embedded image.');
  }

  const mimeType = match[1].toLowerCase();
  const extension = imageExtensions.get(mimeType);
  if (!extension) {
    throw new Error(`Google Docs export returned unsupported image type "${mimeType}".`);
  }

  const contents = Buffer.from(match[2], 'base64');
  if (contents.length === 0 || contents.length > maximumImageBytes) {
    throw new Error('Google Docs image is empty or exceeds the 20 MB limit.');
  }
  return { contents, extension };
}

function relativeImageUrl(pageSlug, assetPath) {
  const depth = pageSlug === 'index' ? 0 : pageSlug.split('/').length;
  return `${'../'.repeat(depth)}${assetPath}`;
}

function escapeHtmlAttribute(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function prepareGoogleDocImages(
  references,
  pageSlug,
  fetchImpl = fetch,
) {
  if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(pageSlug)) {
    throw new Error('Google Docs tab has an invalid page slug for image assets.');
  }

  const assets = [];
  const htmlImages = [];
  for (let index = 0; index < references.length; index += 1) {
    const reference = references[index];
    let image;
    if (reference.src.startsWith('data:')) {
      image = parseDataImage(reference.src);
    } else {
      const response = await fetchGoogleImage(reference.src, fetchImpl);
      const mimeType = response.headers
        .get('content-type')
        ?.split(';', 1)[0]
        .trim()
        .toLowerCase();
      const extension = imageExtensions.get(mimeType);
      if (!extension) {
        throw new Error(
          `Google image download returned unsupported content type "${mimeType ?? 'unknown'}".`,
        );
      }
      const contentLength = Number(response.headers.get('content-length'));
      if (contentLength > maximumImageBytes) {
        throw new Error('Google Docs image exceeds the 20 MB limit.');
      }
      const contents = Buffer.from(await response.arrayBuffer());
      if (contents.length === 0 || contents.length > maximumImageBytes) {
        throw new Error('Google Docs image is empty or exceeds the 20 MB limit.');
      }
      image = { contents, extension };
    }

    const assetPath = `images/google-doc/${pageSlug}/image-${index + 1}.${image.extension}`;
    const alt = escapeHtmlAttribute(
      String(reference.alt ?? '').replace(/[\r\n]+/g, ' '),
    );
    assets.push({ path: assetPath, contents: image.contents });
    htmlImages.push(
      `<img src="${relativeImageUrl(pageSlug, assetPath)}" alt="${alt}" loading="lazy" />`,
    );
  }

  return { assets, htmlImages };
}
