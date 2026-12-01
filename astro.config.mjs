import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { readFileSync } from 'node:fs';

const googleDocTabs = JSON.parse(
  readFileSync(new URL('./google-doc-tabs.generated.json', import.meta.url), 'utf8'),
);

const [owner, repository] = process.env.GITHUB_REPOSITORY?.split('/') ?? [];
const base =
  repository && repository !== `${owner}.github.io`
    ? `/${repository}/`
    : '/';

function createSidebarItem(tab) {
  if (!tab.children) {
    return { label: tab.title, slug: tab.slug };
  }

  const items = tab.children.map(createSidebarItem);
  if (tab.file) {
    items.unshift({
      label: tab.pageLabel ?? tab.title,
      slug: tab.slug,
    });
  }

  return { label: tab.title, items };
}

export default defineConfig({
  site: 'https://frc5113.github.io',
  base,
  output: 'static',
  integrations: [
    starlight({
      title: 'Lemon Docs',
      description: 'Team documentation for Combustible Lemons.',
      sidebar: googleDocTabs.map(createSidebarItem),
    }),
  ],
});
