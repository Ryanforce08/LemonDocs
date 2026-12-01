import TurndownService from 'turndown';
import { prepareGoogleDocImages } from './google-doc-images.mjs';

function createConverter(imageReferences) {
  const converter = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
  });
  converter.addRule('google-doc-headings', {
    filter: (node) => /^H[1-5]$/.test(node.nodeName),
    replacement: (content, node) =>
      `\n\n${'#'.repeat(Number(node.nodeName[1]) + 1)} ${content}\n\n`,
  });
  converter.addRule('google-doc-redirect-links', {
    filter: (node) =>
      node.nodeName === 'A' &&
      node.getAttribute('href')?.startsWith('https://www.google.com/url?'),
    replacement: (content, node) => {
      const destination = new URL(node.getAttribute('href')).searchParams.get(
        'q',
      );
      return destination ? `[${content.trim()}](${destination})` : content;
    },
  });
  converter.addRule('google-doc-list-indentation', {
    filter: (node) =>
      node.nodeName === 'LI' &&
      node.parentNode?.nodeName === 'UL' &&
      /\blst-kix_[\w-]+-\d+\b/.test(
        node.parentNode.getAttribute('class') ?? '',
      ),
    replacement: (content, node) => {
      const listClass = node.parentNode?.getAttribute('class') ?? '';
      const depth = Number(
        listClass.match(/\blst-kix_[\w-]+-(\d+)\b/)?.[1] ?? 0,
      );
      return `${'  '.repeat(depth)}- ${content.trim()}\n`;
    },
  });
  converter.addRule('google-doc-images', {
    filter: 'img',
    replacement: (_content, node) => {
      const src = node.getAttribute('src');
      if (!src) {
        return '';
      }
      const index = imageReferences.push({
        src,
        alt: node.getAttribute('alt') ?? '',
      });
      return `GOOGLE_DOC_IMAGE_${index - 1}`;
    },
  });
  return converter;
}

export async function convertGoogleDocHtml(html, pageSlug, fetchImpl = fetch) {
  const imageReferences = [];
  let markdown = createConverter(imageReferences)
    .turndown(html)
    .replace(/^\u00a0+/gm, '')
    .replace(/\u00a0/g, ' ')
    .trim();

  const { assets, htmlImages } = await prepareGoogleDocImages(
    imageReferences,
    pageSlug,
    fetchImpl,
  );
  for (let index = 0; index < htmlImages.length; index += 1) {
    markdown = markdown.replaceAll(
      `GOOGLE_DOC_IMAGE_${index}`,
      htmlImages[index],
    );
  }
  return { markdown, assets };
}
