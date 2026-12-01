import assert from 'node:assert/strict';
import test from 'node:test';
import { createGoogleDocTabs } from './google-doc-tab-tree.mjs';

test('creates nested pages and keeps the first root tab at the site home', () => {
  const tabs = createGoogleDocTabs([
    { tabProperties: { tabId: 't.home', title: 'What is this' } },
    {
      tabProperties: { tabId: 't.build', title: 'Build Team' },
      childTabs: [
        {
          tabProperties: { tabId: 't.software', title: 'Software' },
          childTabs: [
            {
              tabProperties: { tabId: 't.pid', title: 'PID & FF' },
            },
          ],
        },
      ],
    },
  ]);

  assert.equal(tabs[0].file, 'index.md');
  assert.equal(tabs[0].slug, 'index');
  assert.equal(tabs[1].file, 'build-team.md');
  assert.equal(tabs[1].children[0].file, 'build-team/software.md');
  assert.equal(
    tabs[1].children[0].children[0].file,
    'build-team/software/pid-ff.md',
  );
  assert.equal(
    tabs[1].children[0].children[0].slug,
    'build-team/software/pid-ff',
  );
});

test('automatically reflects added tabs and their live ordering', () => {
  const tabs = createGoogleDocTabs([
    { tabProperties: { tabId: 't.home', title: 'Home' } },
    { tabProperties: { tabId: 't.new', title: 'New Section' } },
    { tabProperties: { tabId: 't.old', title: 'Existing Section' } },
  ]);

  assert.deepEqual(
    tabs.map(({ title }) => title),
    ['Home', 'New Section', 'Existing Section'],
  );
  assert.equal(tabs[1].file, 'new-section.md');
});

test('uses unique safe slugs for tabs with duplicate titles', () => {
  const tabs = createGoogleDocTabs([
    { tabProperties: { tabId: 't.home', title: 'Home' } },
    { tabProperties: { tabId: 't.one', title: 'FAQ' } },
    { tabProperties: { tabId: 't.two', title: 'FAQ' } },
  ]);

  assert.equal(tabs[1].slug, 'faq');
  assert.equal(tabs[2].slug, 'faq-t-two');
});

test('rejects a missing tab hierarchy or malformed tab entry', () => {
  assert.throws(() => createGoogleDocTabs(undefined), /did not return a tab hierarchy/);
  assert.throws(
    () => createGoogleDocTabs([{ tabProperties: { title: 'Missing ID' } }]),
    /without an ID or title/,
  );
});
