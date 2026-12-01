function slugify(value, fallback) {
  const slug = value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || fallback;
}

function uniqueSlug(base, id, usedSlugs) {
  let slug = base;
  if (usedSlugs.has(slug)) {
    slug = `${base}-${slugify(id, 'tab')}`;
  }

  let suffix = 2;
  while (usedSlugs.has(slug)) {
    slug = `${base}-${slugify(id, 'tab')}-${suffix}`;
    suffix += 1;
  }

  usedSlugs.add(slug);
  return slug;
}

export function createGoogleDocTabs(apiTabs) {
  if (!Array.isArray(apiTabs) || apiTabs.length === 0) {
    throw new Error('Google Docs API did not return a tab hierarchy.');
  }

  function createTabs(tabs, parentDirectories = [], isRoot = false) {
    if (!Array.isArray(tabs)) {
      throw new Error('Google Docs API returned an invalid child-tab hierarchy.');
    }

    const usedSlugs = new Set();
    return tabs.map((apiTab, index) => {
      const { tabId, title } = apiTab?.tabProperties ?? {};
      if (
        typeof tabId !== 'string' ||
        !tabId ||
        typeof title !== 'string' ||
        !title
      ) {
        throw new Error('Google Docs API returned a tab without an ID or title.');
      }

      const fallback = `tab-${slugify(tabId, 'unknown')}`;
      const isHomeTab = isRoot && index === 0;
      const localSlug = uniqueSlug(
        slugify(title, fallback),
        tabId,
        usedSlugs,
      );
      const directories = [...parentDirectories, localSlug];
      const tab = {
        title,
        id: tabId,
        file: isHomeTab
          ? 'index.md'
          : [...parentDirectories, `${localSlug}.md`].join('/'),
        slug: isHomeTab ? 'index' : directories.join('/'),
      };

      const childTabs = apiTab.childTabs ?? [];
      if (!Array.isArray(childTabs)) {
        throw new Error(
          `Google Docs API returned an invalid child-tab hierarchy for "${title}".`,
        );
      }
      if (childTabs.length > 0) {
        tab.children = createTabs(childTabs, directories);
      }
      return tab;
    });
  }

  return createTabs(apiTabs, [], true);
}
