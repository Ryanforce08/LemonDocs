# Lemon Docs

This Astro Starlight site publishes the team's Google Doc in a searchable,
responsive documentation layout. Each site build fetches the document's tabs
individually, converts them to Markdown, and mirrors their nested organization
in the sidebar. The tab hierarchy is discovered from the Google Docs API on
every build, so newly added, renamed, moved, or reordered tabs are reflected
automatically.

## Run locally

Install Node.js 22 or newer, then run:

```sh
npm install
npm run dev
```

The dev and build commands discover the current tab hierarchy and fetch each
tab's content before starting/building. This requires the `GOOGLE_SERVICE_ACCOUNT_JSON`
environment variable; see [Google Docs API access](#google-docs-api-access)
below. On Windows PowerShell, set it from a key file stored outside this
repository:

```powershell
$env:GOOGLE_SERVICE_ACCOUNT_JSON = Get-Content -Raw 'C:\path\outside\repo\service-account.json'
npm run dev
```

Generated Markdown pages in `src/content/docs/` and the generated tab-tree
configuration are intentionally ignored by Git.

## Deploy to GitHub Pages

1. Push this project to the repository's `main` branch.
2. In the repository settings, set **Pages → Build and deployment → Source** to
   **GitHub Actions**.
3. The workflow deploys on each push to `main`, once daily at 07:17 UTC, or
   whenever **Run workflow** is selected in the Actions tab.

For project pages, the site automatically uses the repository-name URL prefix.
For a `username.github.io` repository, it uses the root URL.

The Google Doc must remain accessible to anyone with its link so the sync can
export each tab's HTML content.

## Google Docs API access

Automatic discovery requires authenticated access to the Google Docs API.
Enable the [Google Docs API](https://console.cloud.google.com/apis/library/docs.googleapis.com)
in a Google Cloud project, create a service account, and grant its email Viewer
access to the document. Add the service-account JSON key as the repository
Actions secret `GOOGLE_SERVICE_ACCOUNT_JSON`. The workflow uses it to call
`documents.get` with tab content included, then exports each discovered tab.
Keep the key in GitHub Secrets and outside the repository; do not commit it.

The generated site follows the tab order and nesting from the document. Page
URLs are derived from tab titles and nesting, so renaming or moving a tab can
change its URL.
