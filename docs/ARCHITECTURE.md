# Architecture

XRPLD C++ Reference has two independently maintainable parts:

1. **The documentation extraction engine** (`scripts/documentation/`). It runs at build time, pins a rippled commit, runs Doxygen, and turns the output into a validated, versioned JSON dataset.
2. **The React documentation browser** (`src/`). It is a static single-page application that consumes only that dataset.

The two meet at one boundary: the data contract in `contract/`. The browser never reads Doxygen XML, and the engine knows nothing about the browser. The dataset can therefore serve other consumers too.

## Directory organisation

```
contract/                    Published data contract shared by the engine and the browser
  constants.js               Schema version, symbol kinds, dataset file names, search index columns
  schema.js                  Zod schemas for every published file
  developer-notes.js         Developer notes schema, symbol links, browser-side overload hashing
  transaction-reference.js   Transaction Reference schemas and file names
  markdown.js                Safe Markdown subset used by developer notes
scripts/documentation/
  cli.js                     Command entry point (extract, build, generate, validate, fixtures)
  build-dataset.js           Orchestrates normalisation, resolution, generation and validation
  config/                    Doxygen pin, Doxyfile overlay, source categories, X-macro configuration
  extraction/                Git pinning, Doxygen installation and execution, extraction records, fixtures
  parsing/                   Order-preserving XML tree, Doxygen readers, warning log, source file reader
  normalization/             Doxygen XML to internal symbol model, corrections, exclusions
  resolution/                Signature keys, symbol URLs, collision detection, reference and scope resolution
  generation/                Declarations, public records, shards, search index, navigation, coverage, writer
  validation/                Dataset integrity, source-location verification, published-dataset validation
src/
  main.jsx                   Browser entry point: creates the dataset client and renders the app
  app/                       App, routes, root layout, dataset provider, not-found and error pages
  components/                Shared presentation: layout, navigation, feedback states, UI primitives
  features/
    navigation/              Namespace and class tree in the sidebar
    home/                    Overview page: hero, server architecture, essential types, Developer Notes, namespaces, resources, revision, statistics
    search/                  Ranking engine, header search box, full results page with filters
    symbols/                 Reference pages: member tables, method pages, inheritance, clickable types
    transactions/            Transaction Reference: client, search entries, landing, list, detail and table pages
  services/documentation/    Dataset client, symbol directory, GitHub source links (no React)
  hooks/                     Dataset context, resource loading, theme
  config/                    Site settings and route helpers
  utils/                     Symbol kind labels, expression text
  styles/                    Design tokens and global styles
tests/
  fixtures/rippled-subset/   Real Doxygen output and source for 25 rippled source files and 5 X-macro files at develop commit c2534ff
  helpers/                   Record builders, fixture dataset server, app renderer
  integration/               End-to-end pipeline tests
  e2e/                       Playwright tests against the full generated dataset
  setup/                     jsdom test setup
developer-notes/             Hand-written developer notes and code examples (see developer-notes/README.md)
transaction-reference/       Transaction Reference data imported from xrpl.org (see transaction-reference/README.md)
scripts/transaction-reference/ Import and validation of the Transaction Reference (`npm run txref:import`, `txref:validate`)
scripts/start-local.sh       One-command local start (`npm start`)
scripts/deployment/          Production server (`npm run serve`) and manual Railway deployment (`npm run deploy:railway`)
railpack.json                Railway build settings: Node 22 and the production server start command
docs/                        Architecture, limitations, research records
```

Unit tests sit next to the modules they test (`*.test.js`).

## Pipeline

```
XRPLF/rippled release tag (SOURCE_RELEASE: 3.5.0)
  │  extraction/git-repository.js     fetch the tag, require it to resolve to the pinned SHA, verify it is on SOURCE_REPOSITORY.branch (release/3.5.x), detached checkout, clean tree
  ▼
Pinned commit SHA
  │  extraction/doxygen-runner.js     Doxygen 1.17.0 (checksum-verified) + config/Doxyfile.overlay
  ▼
.cache/extractions/<sha>/             xml/, doxygen-warnings.log, source-revision.json
  │  normalization/build-source-model.js
  ▼
Internal symbols                      source-local IDs, token lists with refIds
  │  normalization/corrections/*      deterministic, tested fixes for known Doxygen deviations
  │  normalization/documentation-inheritance.js  label documentation Doxygen copied from an overridden member
  │  normalization/exclusions.js      categories, anonymous/phantom namespaces, macros, friend classes
  │  resolution/symbol-paths.js       deterministic URLs, collision detection (fatal)
  │  resolution/scope-references.js   links proven by C++ scope rules
  │  resolution/reference-resolution.js  refId → public path; unresolved → plain text
  ▼
Public records                        contract/schema.js
  │  generation/symbol-records.js     completeDerivedEdges: every base-class edge has its derived edge
  │  generation/dataset-assembly.js   shards, search index, navigation, relationships
  │  validation/dataset-integrity.js  schemas, single SHA, unique paths, no broken links (fatal)
  ▼
public/data/<sha>/                    atomically written; current.json written last
```

## Source revision pinning

- **The documented release is pinned in `contract/constants.js`** as `SOURCE_RELEASE`: rippled **3.5.0**, commit `fc46e966d221aea0b78d9d3088c5c0be4151b79f`. It is the official, PGP-signed `3.5.0` release tag of `XRPLF/rippled`.
- **`extract` defaults to the pinned release.** It fetches the tag and fails unless the tag resolves to exactly the pinned SHA, so a moved tag can't silently change the documentation. It also verifies that the commit is reachable from `origin/<branch>`, where the branch is `SOURCE_REPOSITORY.branch` (`release/3.5.x`, because the 3.5.0 release commit is not on `develop`).
  - If the cached checkout is shallow, it first fetches that branch's history back to 30 days before the release, so that ancestry check can be computed.
  - `--commit <sha>` remains an explicit override for an untagged commit, and is still required to be reachable from that branch.
  - Nothing tracks `develop` or the latest release automatically. Changing the documented release means editing `SOURCE_RELEASE` and regenerating.
- It checks out the commit in detached mode, requires a clean tree, and re-checks `HEAD` after Doxygen finishes.
- The extraction directory is named after the full commit SHA. `build` refuses to run unless the source checkout is still at that SHA with no modifications. The fixture uses a hashed source snapshot for the same check.
- Every published file carries `schemaVersion` and `commitSha`. Integrity validation fails if any file disagrees.
- The writer stages the dataset, swaps it into `public/data/<sha>/`, deletes datasets for other commits, and then writes `public/data/current.json`. A deployment therefore never mixes revisions.
- `manifest.json` records the repository, branch, release tag (`source.tag`: `3.5.0`, or `null` for an untagged commit), SHA, commit date, extraction and generation times, Doxygen version, configuration hash, generator version, input scope, and SHA-256 hashes of every top-level file.
- **The header, footer and overview display the release from the manifest:** `rippled 3.5.0 · fc46e96`, with links to the release page and the commit. Nothing is hard-coded. An untagged dataset (such as the test fixture) shows `XRPLF/rippled@develop <sha>` as before. The schema version is 1.1.0, which added `source.tag`.
- GitHub links are not stored per record. The browser builds them from `manifest.source` and each record's `location`: `https://github.com/XRPLF/rippled/blob/<sha>/<file>#L<line>`.

## Symbol identity and URLs

Doxygen IDs hash the declaration text. They are used only as join keys inside one build and never appear in published data.

- A compound's path comes from its scope chain, with one encoded segment per name: `xrpl/ApplyContext`, `std/hash%3Cxrpl%3A%3AAccountID%3E`.
- A member's path is its owner's path plus its name segment. Operators use readable names (`operator-equal`, `operator-call`, `operator-conversion-bool`), which keeps `/` out of every segment.
- A function has two paths:
  - its overload set, e.g. `xrpl/ApplyContext/view`, which stays valid as overloads are added or removed;
  - its individual overload, e.g. `xrpl/ApplyContext/view/8ca9df3f`, where the suffix is the first 8 hex digits of the SHA-256 of its signature key.
- The signature key covers the qualified name, normalised parameter types, `const` and reference qualifiers, and template parameters. For templates it also covers the return type and requires clause. Parameter names and default arguments are excluded, so renaming a parameter does not change a URL.
- Every symbol path and overload-set path is checked for uniqueness. A collision stops the build and prints every claimant.

## References and links

- **Type links** come only from Doxygen's structured `<ref refid>` elements, or from the scope rule below. Text matching is never used to create a link.
- **The scope rule** links an identifier to an enclosing class when C++ unqualified lookup is certain to find that class's injected class name. That means:
  - the name is not qualified;
  - no nearer class declares the name;
  - no template parameter in scope has the name;
  - no nearer class has a base class whose members are unknown.

  These links are marked `resolution: "scope"`.

- **Unresolved references** degrade to plain text, and their reasons are counted in the coverage report. Integrity validation guarantees that every published link target exists.
- **Enumerator links** target their enum's page with a fragment.

## Data organisation

| File                   | Purpose                                                                                                                        | Loaded                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| `manifest.json`        | Revision, provenance, file hashes, counts                                                                                      | At startup                   |
| `search-index.json`    | One row per symbol or overload set: `[path, name, qualifiedName, kind, role, scope, category, brief, shard, overloads]`        | At startup (≈362 KB gzipped) |
| `navigation.json`      | Namespace and class tree, without members                                                                                      | At startup (≈14 KB gzipped)  |
| `symbols/<shard>.json` | Full records, one shard per class or namespace; large namespaces are split by first letter, and overloads always share a shard | On demand                    |
| `relationships.json`   | Inheritance edges, alias targets, friend relationships                                                                         | On demand                    |
| `coverage-report.json` | Coverage, corrections, unresolved items, warnings                                                                              | Diagnostics                  |

Shard file names are a hash of the shard key. The search index maps every row to its shard, so any path can be loaded with one request.

Records are designed for focused pages:

- each function carries a complete `declaration` token list, so the browser never assembles C++;
- each class lists its member paths in source order;
- descriptions are structured blocks (paragraphs, lists, code) with inline code, emphasis, URLs and links;
- `documentation.inheritedFrom` names the overridden member whose documentation Doxygen copied (`INHERIT_DOCS`). It is set only when the override has no documentation comment of its own, and the page shows "Documentation inherited from …".

## Documentation browser

### Data flow

```
public/data/current.json ──► manifest.json ──► navigation.json + search-index.json   (startup, validated)
                                                         │
                                symbol directory: path → shard, name, kind, brief
                                                         │
                               symbols/<shard>.json   (on demand, validated, cached)
```

- `services/documentation/dataset-client.js` fetches every file and validates it against the shared Zod contract exactly once. It also checks that every file belongs to the commit in `current.json`, and caches each file by commit and shard. `current.json` is fetched with `no-cache`; everything else lives under a commit-specific path and can be cached indefinitely.
- `DatasetProvider` loads the startup files once and exposes the manifest, the navigation tree and the symbol directory through React context. Pages load their own shard with `useResource`, which ignores results that arrive after the user has moved on.
- Lint rules forbid code in `src/` from importing `scripts/` or Node built-ins. The browser depends only on `contract/` and the published files.

### Routing

- `/` is the overview page, and `/symbols/<path>` is a symbol page using the published path. Unknown routes get a not-found page, and the production server answers them with HTTP 404 (see [Search engine indexing](#search-engine-indexing)).
- Symbol paths are read from `location.pathname`, not from route parameters. React Router decodes parameters, which would turn an encoded `%2F` inside a segment into a path separator. The raw pathname keeps the published encoding exactly.
- `/symbols/<overload set>` lists every overload, and `/symbols/<overload set>/<hash>` shows a single overload.
- `/transactions/...` holds the Transaction Reference (see [Transaction reference](#transaction-reference)).
- The home and symbol pages are lazy-loaded route chunks. The homepage lists symbols by qualified name from `src/config/site.js` (`ARCHITECTURE_SYMBOLS`, `ESSENTIAL_TYPES`, `FEATURED_NAMESPACES`). Each row shows only the Developer Notes `purpose`, loaded through `useDeveloperNotes`, or an "Add notes" link to the symbol page; it never shows Doxygen briefs. `tests/integration/homepage-symbols.test.js` checks that every listed name exists in the published dataset. `ScrollRestoration` restores scroll positions on Back and Forward.

### Search

`features/search/services/search-engine.js` is a small, deterministic ranking engine over the search index (19,218 rows for rippled 3.5.0). It is used instead of a general fuzzy-search library because C++ identifiers need exact, explainable ranking. Matches rank in tiers:

1. exact name, matching case;
2. exact name, ignoring case;
3. exact qualified name;
4. qualified-name suffix (`ApplyContext::view`);
5. name prefix;
6. camel-case or underscore word start (`Context` finds `ApplyContext`);
7. name substring;
8. qualified-name substring.

Ties go to types before members, then shorter names, then shorter qualified names, then alphabetical order. Queries containing `::` match qualified names. Results can be filtered by kind group and top-level namespace. Over the full dataset, each query takes a few milliseconds, so the engine runs on the main thread without a Web Worker. `tests/integration/search-quality.test.js` checks ranking for the specification's example queries and keeps queries under 50 ms.

The Transaction Reference has its own engine instance (`createSearchEngine` over `transactionSearchEntriesOf()`), so C++ rankings are untouched. `grouped-search.js` runs both engines and shows the results in two groups, "C++ Reference" first and "Transaction Reference" second: up to 10 C++ suggestions in the header (or up to 5 transaction suggestions when only transactions match), and up to 100 each on the results page. When both match, the header shows the top 5 C++ and top 3 transaction suggestions so both groups are visible without scrolling; the ranking is unchanged and "See all" opens the full results. The kind filters `transactionTypes`, `commonFields`, `pseudoTransactions` and `resultCodes` select only transaction entries; C++ kind and namespace filters exclude them. When the Transaction Reference has not loaded, search shows C++ results exactly as before.

The header search box follows the WAI-ARIA combobox pattern: `/` focuses it, arrow keys move through suggestions, Enter opens the selected suggestion or the full results page, and Escape closes it. `/search?q=&kind=&scope=` is a shareable results page with filters.

### Reference pages

`features/symbols/components/symbol-sections.jsx` builds the sections for each kind of symbol. The page renders them in order, and adds an "On this page" table of contents on wide screens when there are at least four sections.

| Kind                 | Sections                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Class, struct, union | Description, declaration, template parameters, inheritance (base-class tree and derived classes), member tables (constructors and destructor, methods, static methods, operators, fields, type aliases, enums, friend functions, protected members, collapsed private members), nested types, friend classes, deduction guides, inherited members |
| Function overload    | Description, declaration, template parameters, parameters (type, default, description, direction), return value, explicit specializations, other overloads                                                                                                                                                                                        |
| Overload set         | Table of every overload                                                                                                                                                                                                                                                                                                                           |
| Variable             | Description, declaration, type, initial value                                                                                                                                                                                                                                                                                                     |
| Type alias           | Description, declaration, template parameters, aliased type                                                                                                                                                                                                                                                                                       |
| Enum                 | Description, declaration, enumerators with addressable rows (`#name`)                                                                                                                                                                                                                                                                             |
| Namespace            | Description, nested namespaces and classes, functions, variables, type aliases, enums                                                                                                                                                                                                                                                             |

- **Member sections on class pages start collapsed.**
  - Description, Declaration, Template parameters and Inheritance stay open.
  - Each member group (Constructors and destructor, Methods, Static methods, Operators, Fields, Type aliases, Enums, Friend functions, Protected members, Private members), Nested types, Friend classes and Deduction guides is a `CollapsibleSection` showing its count. `SymbolPage` holds which of them are open.
  - Inherited members keeps its per-base disclosure.
- **Member fragments.** Every member row has an id derived from the member's published path relative to its class: `#member-<name>` for non-functions and `#member-<name>/<overload hash>` for overloads, with path segments decoded. Ids therefore don't depend on table position or on other members.
  - A fragment naming a member, or an existing section id such as `#methods`, opens the containing section and then scrolls to the target.
  - `hidden="until-found"` was evaluated so browser Find could open collapsed sections. Chromium and Firefox support it, but React 19.3 renders it as plain `hidden` and has no `onBeforeMatch`, so it isn't used; the per-section filters cover finding members.
- **Member filters.** Each member group has its own filter (`FilterableMemberTable`) over the members already on the page. It matches case-insensitively and ignores whitespace, against the name, the displayed signature, the return or field type, the signature key and the qualifier tags. No separate index is built, and global search is unchanged.
- **Types are clickable everywhere they have a published target:** declarations, parameter and return types, field and alias types, default values and base classes. Anything without a target is plain text.
- **The inheritance tree** is built from `relationships.json`, which is loaded once and cached. Inherited members load the base class's shard only when that base is expanded.
- **The search engine** is built from the search index on the first query, so pages that never search do not pay for it.
- **Namespace member lists** come from the search index, so even the `xrpl` namespace renders without loading its member shards.
- **On narrow screens,** reference tables stack each row into name, type and description.

### Layout and design

The layout follows the navigation model of Revit API Docs: a dark header, a left namespace and class tree, and one readable content column (60 rem maximum). There is no permanent right-hand column. A table of contents will be added only to pages long enough to need one.

- Below 60 rem the sidebar becomes a drawer. It is opened from the header, closes on navigation, Escape or the backdrop, and receives focus when it opens.
- The tree renders a node's children only when it is expanded, because the `xrpl` namespace has over a thousand classes. The current page's ancestors expand automatically and the active row scrolls into view.
- **The header logo** is `images/xrpld-logo.svg`, a single `currentColor` path. It is drawn as a CSS mask filled with the header text colour, so it is near-white on the navy header in both themes, with no JavaScript and no second asset. SVGs are never inlined (`build.assetsInlineLimit`), so the logo is one cached file.
- **The favicon** is `images/xrpld-favicon.svg`: the same path, with a `prefers-color-scheme` rule that draws it black in light browser themes and white in dark ones. `images/xrpld-logo-black.png` is the fallback for browsers without SVG favicons.
- Light and dark themes are defined as CSS custom properties in `styles/tokens.css`. An inline script in `index.html` applies the saved or system theme before first paint.
- Components use CSS Modules. Fonts are system fonts, so nothing is requested from third parties.
- Accessibility: a skip link, landmark roles, breadcrumbs with `aria-current`, labelled disclosure buttons with `aria-expanded`, visible focus outlines, and reduced-motion support.

## Developer notes

`developer-notes/` holds hand-written guidance, separate from the generated dataset. The contributor guide is `developer-notes/README.md`.

- **Isolation.** The pipeline never reads or writes the directory. The dataset writer only replaces `public/data/`.
- **Format.** There is one JSON file per function family or class, keyed by `symbol` (the qualified name). Each file holds `purpose`, `importantNotes` and `examples`. Examples for a function carry the overload's published `signatureKey`.
- **Loading.** Vite bundles the JSON files, the catalog, the Markdown renderer and the C++ highlighter into one lazily loaded chunk, `developer-notes-module`. A symbol page requests it after the page renders. If it is still loading or fails, the page looks exactly as it does without notes.
- **Rendering.** The page appends collapsed "Developer notes" (Purpose and Important notes) and "Code examples" sections after the generated sections.
  - Purpose and Important notes appear on the class page, or on a function's overload list and every overload.
  - Function examples appear only on the overload whose signature they name.
  - A section without content is not rendered.
- **Links.** `symbol:` links take a qualified name or a signature key. Links to individual overloads reproduce the pipeline's SHA-256 overload hash with Web Crypto.
- **Drafts.** A file or an example with `"draft": true` appears only in the dev server. In production builds, `scripts/build/exclude-draft-notes.js` replaces the notes module with one generated from published content only, so no draft content or draft file name reaches `dist/` or `dist-pages/`.
- **Safety.** Markdown is parsed into a tree and rendered as React elements, never as HTML. Only `https:`, `http:` and `symbol:` links are created.
- **Validation.** `npm run notes:validate` (`scripts/developer-notes/`) checks the schema, duplicates, symbols, example signatures and every link against the published dataset. It also runs in `npm test`.
- **Search.** Notes are not searched yet. The deferred design:
  - load the notes chunk on the first query;
  - match the query against Purpose text only;
  - append matches as a new, lowest ranking tier, so existing rankings and the 50 ms budget are unaffected.

## Community contributions

Every symbol page except namespace pages has a contribution button (`src/features/contributions/`). It reads "Improve Developer Notes" when the page shows published notes, and "Add Developer Notes" otherwise. It collects suggested Developer Notes and turns them into a prefilled GitHub issue. It never changes documentation.

- **Label.** The label is decided by `hasPublishedNotes` in the lazily loaded Developer Notes module, using the same per-page lookup that renders the notes.
  - Purpose or Important notes count wherever they are shown, which for a function family is the overload list and every overload.
  - Code examples count only on their own overload's page.
  - Draft entries and draft examples don't count.
  - While notes load, an invisible placeholder of the same size holds the space, so the label never changes after it appears. If the notes can't load, the page shows none and the label is "Add Developer Notes".
- **Isolation.** `SymbolPage` passes the button a plain description built from data already on the page: the qualified name; the current overload (`signatureKey` and readable signature) on an overload page; or every overload on an overload-set page. The feature doesn't import Developer Notes code or symbol internals, and it makes no requests.
- **Loading.** The form (`ContributionDialog`) is a separate chunk loaded on the first click. If it fails to load, a short message appears and the page keeps working.
- **Form.** A native modal `<dialog>` (focus trapping, Escape, inert background) offers Purpose, Important notes and Code examples. Fields appear for the ticked categories, and text is kept when a category is unticked; only ticked categories are submitted. Validation names each problem in a summary and next to its field, then moves focus to the first one. A draft survives Cancel until the page changes, and the form resets after a hand-off to GitHub.
- **Issue.** `contribution-issue.js` builds the title `Developer Notes: <qualified name>` and a Markdown body. The body has the symbol, the overload's readable signature and exact signature key, the page link, the chosen categories, and each example in a `cpp` fence. A fence is always longer than any run of backticks in the code, and indentation is preserved.
  - The URL is `https://github.com/BraedonKlock/XRPL-Core-Reference/issues/new?title=…&body=…`, encoded with `URLSearchParams` and opened with `window.open(…, 'noopener,noreferrer')`. That is a navigation, not a form submission, so `form-action 'self'` still applies unchanged.
  - **No `labels` parameter is sent.** GitHub returns 404 for a prefilled parameter the visitor lacks permission to use.
- **Long contributions.** URLs longer than 8,000 characters fail with 414.
  - For those, the full body is copied to the clipboard first, then GitHub opens with a short body asking the contributor to paste.
  - If copying fails, GitHub isn't opened. The full text is shown read-only to copy by hand, with a link to the issue form.
- **Trust.** Contributed text is only ever placed in form controls and the issue URL, never rendered. Everything is reviewed on GitHub before anyone adds it to `developer-notes/` by hand.

## Transaction reference

A separate reference to XRPL transactions at `/transactions`, built from `transaction-reference/` (see `transaction-reference/README.md`). It is not part of the C++ dataset. Transaction types are JSON objects, not C++ symbols, so the Doxygen pipeline and `public/data/` are untouched.

- **Categories.** Transaction types (79), common fields (18), pseudo-transactions (3) and result codes (156), as documented in xrpl-dev-portal at the commit in `source.json`. rippled 3.5.0 also defines four transaction types that xrpl.org does not document; they are not included.
- **Navigation.** The sidebar (accessible name "Reference navigation") shows a "Transaction Reference" tree below the namespace tree, in the same scroll area. `TransactionReferenceTree` reuses the namespace tree's styles and expansion helper. Its four categories (and the six result-code prefixes) are collapsed by default; the category, and the prefix, of the current page open automatically and stay open. The current entry is highlighted and scrolled into view inside the sidebar. Field and result-code entries link to their anchors, and the mobile drawer closes on anchor changes as well as page changes. If the Transaction Reference cannot load, the section is left out.
- **Routes.** `/transactions`, `/transactions/types`, `/transactions/types/<Name>`, `/transactions/pseudo-transactions`, `/transactions/pseudo-transactions/<Name>`, `/transactions/common-fields` (anchor per field) and `/transactions/result-codes` (anchor per category and code). `transactionReferenceRoutes()` in `src/config/routes.js` lists them for the sitemap and the server.
- **Build.** `scripts/build/transaction-reference-files.js` validates the data and emits static JSON under `reference-data/transactions/`: `index.json` (everything except the examples), one file per transaction and pseudo-transaction, and the MIT License notice. The dev server serves the same files. Nothing is fetched from xrpl.org at runtime.
- **Loading.** `main.jsx` creates `createTransactionReferenceClient()` and starts loading `index.json` at startup, beside the dataset; it does not block the app. Pages load as one lazy route chunk. Detail pages fetch their own entry file.
- **Pages.** JSON examples are shown exactly as stored, in the existing `CodeBlock`, never reserialized. Normalization records are not shown. Each page links to its official xrpl.org page; the source, copyright and MIT License attribution appear once, on the landing page. A transaction's C++ link is resolved through the dataset directory and shown as plain code if the symbol is missing. Amendment requirements are shown without claiming they are enabled on any network.
- **SEO.** Each page has a title, description and canonical URL. The 87 URLs are appended to `sitemap.xml` after the C++ URLs. The production server reads `reference-data/transactions/index.json` at startup and answers unknown `/transactions` paths with 404.
- **Tests.** `scripts/transaction-reference/*.test.js` (normalization, validation), `scripts/build/transaction-reference-files.test.js`, `tests/integration/transaction-reference.test.js` (counts, rippled cross-check, routes, sitemap, grouped search), `src/app/TransactionReferencePages.test.jsx` and `tests/e2e/transaction-reference.spec.js` (pages, links, search, sitemap, 404s, axe).

## Search engine indexing

The site stays a client-rendered application. Search engine support is a build step, a few server rules and page metadata; there is no pre-rendering or server-side rendering.

- **Production origin:** `SITE_ORIGIN` (`https://xrpld.dev`) and `canonicalUrl()` live in `src/config/routes.js`, beside `symbolUrl()`, so the build, the server and the browser share one URL scheme. Every build, including `build:pages`, uses this origin for canonical URLs.
- **Build files:** `scripts/build/seo-files.js` is a Vite plugin that runs only when the site is served from the root (not `build:pages`). It reads `public/data/current.json`, the manifest, the search index and the shards, then writes:
  - `sitemap.xml`: the homepage and selected symbol pages as absolute `https://xrpld.dev` URLs, XML-escaped, deduplicated and sorted, with no `lastmod`, `priority` or `changefreq`. The build fails if a path is not URL-safe or the 50,000-URL or 50 MB limits would be exceeded.
  - `robots.txt`: allows everything and names the sitemap.
  - `images/xrpld-logo-black.png`: a stable URL for `og:image`.
- **Sitemap selection:** a symbol is listed if it is a namespace, class, struct, union, concept or enum; if it is declared at namespace scope; if it, or any overload in its set, has source documentation (`documentation.status` is `present`); or if it has a published Developer Note. Undocumented class members, individual overload pages and search pages are not listed, but stay reachable through links. Published notes come from `publishedNoteSources()`, the same filter that removes drafts from the bundle, so drafts never influence the sitemap.
- **Page metadata:** React's built-in `<title>`, `<link>` and `<meta>` support, with no metadata library.
  - The homepage title is `HOME_PAGE_TITLE`; symbol titles keep the `<qualified name> <kind> – XRPLD C++ Reference` format. A page for one overload of a multi-overload set shows its parameter types.
  - `symbolPageMetadataOf()` (`src/features/symbols/utils/page-metadata.js`) builds the title, description and canonical path from data the page has already loaded. The description is the kind and release, the symbol's own brief when it has one, and its declaring file. It never uses Developer Notes, so unpublished text cannot reach it.
  - `useDocumentDescription()` updates the single static description tag in `index.html` in place and restores it when the page closes, so there is always exactly one description.
  - The canonical link is rendered only by the homepage and symbol pages; `index.html` has none, so no stale canonical can remain. Canonical URLs never contain a query, fragment or trailing slash. The single overload of a function is canonical at its set URL; each overload of a multi-overload set is its own canonical page.
  - The search page, the not-found page and the symbol-not-found state render `<meta name="robots" content="noindex">`.
- **Server:** at startup the server builds a path lookup from the search index already in memory (`createSymbolResolver`). It uses `resolveSymbolPath()` from `src/services/documentation/symbol-directory.js`, the function the browser uses, on the raw request path, so the server and the browser cannot disagree about which symbol URLs exist. Unknown routes and unresolvable symbol paths get the application shell with status 404. `/search` gets `X-Robots-Tag: noindex`. An overload hash under a real function is accepted by shape only; if it does not exist, the page shows "Symbol not found" with a `noindex` tag.
- **Static metadata:** `index.html` carries site-wide Open Graph and Twitter tags and a WebSite JSON-LD block. JSON-LD is a data block, not executed script, so the Content Security Policy is unchanged. Social previews are site-wide because social crawlers do not run JavaScript.
- **Tests:** `scripts/build/seo-files.test.js` (selection, XML, escaping, limits, draft exclusion, build output), `tests/integration/seo-routes.test.js` (every symbol and overload URL is served and rendered, sitemap URLs are their own canonical URLs, titles and descriptions are unique), `scripts/deployment/production-server.test.js` (XML, robots.txt, 404s, `noindex`) and `tests/e2e/seo.spec.js` (metadata in the browser across navigation and history).

## Source categories

`config/source-categories.js` maps repository paths to categories: `production` covers `include`, `src/libxrpl` and `src/xrpld`, and `test` covers `src/test`, `src/tests` and `src/benchmarks`. The selected categories set Doxygen's input and are recorded in the manifest. Every record and search row carries its category, so test symbols can be included and filtered later without schema changes.

## Testing

- Unit tests cover parsing, normalisation, every correction rule, exclusions, signature keys, URLs (including constructors, destructors, operators, conversions, templates, specialisations, overloads and collisions), scope and reference resolution, declarations, assembly, integrity and extraction support. The git pinning tests run against a temporary local repository.
- `tests/integration/rippled-subset-pipeline.test.js` runs the full pipeline over real Doxygen output for 25 rippled source files from `develop` commit `c2534ff9c84422e00711da31629a76f3f59feb98`. The fixture deliberately stays at that snapshot when the published dataset moves to a release, because it tests the pipeline itself rather than the published site. Every correction rule fires on real source in this fixture. The test asserts known facts, such as `ApplyContext::view() const` returning a link to `xrpl/ApplyView`, `STTx` being `final`, and the derived classes of `ReadView`. It also checks that generation is deterministic and that tampering is detected.
- `tests/integration/full-corpus.test.js` runs over the full local extraction when one exists, and skips otherwise.
- `npm run docs:fixtures` regenerates the fixture from the pinned checkout and strips machine-specific paths.
- **Browser unit and component tests** (Vitest with jsdom and React Testing Library) cover the dataset client, symbol directory, routes, source links, tree logic, the resource hook, feedback states, breadcrumbs, the theme toggle, the drawer and documentation rendering.
- `src/features/search/services/search-engine.test.js` covers ranking tiers, qualified queries, case, word starts, filters and limits. `src/features/symbols/utils/symbol-utils.test.js` covers member signatures, tags, grouping, inheritance trees (including cycles), breadcrumbs and initializer formatting.
- `src/app/ReferencePages.test.jsx` checks the real fixture's member tables, inheritance in both directions, lazy inherited members, parameter and return-type links, enumerator anchors, alias links, namespace members, and keyboard search from the header and the results page.
- `src/app/App.test.jsx` renders the whole app against a dataset that the real pipeline builds from the rippled fixture. It checks the overview, sidebar navigation, source links, overloads, encoded paths, not-found pages and data-loading errors.
- `tests/integration/dataset-consistency.test.js` checks the fixture and the published dataset for:
  - a single commit;
  - search rows that match their records;
  - member, scope and inheritance relationships that agree in both directions;
  - distinct overload pages;
  - documentation status that matches the content;
  - source lines that exist;
  - summaries that appear in the rippled source.
- Playwright runs the production build against the full generated dataset. The projects are desktop Chromium, Firefox and WebKit, a Chromium tablet, a Chromium phone and a WebKit phone; `XCR_E2E_BROWSERS` selects the browsers.
  - `navigation.spec.js` covers browsing, breadcrumbs, Back, deep links, encoded URLs, overloads, inherited documentation, theme persistence and the mobile drawer.
  - `accessibility.spec.js` runs axe (WCAG 2.2 AA and best practice) in both themes and tests keyboard operation.
  - `responsive.spec.js` checks for horizontal overflow and the table layout at each size.
  - `errors.spec.js` checks that a failed data file affects only its own section.
  - `performance.spec.js` enforces bundle-size, long-task and search-latency budgets.
  - `deployment.spec.js` runs the GitHub Pages build behind `tests/e2e/support/static-pages-server.js`.
  - `developer-notes.spec.js` runs on the production build. It checks that the committed `isXRP` entry is shared by the overload list and all seven overloads, and that each overload shows only its own published examples. `developer-notes-preview.spec.js` runs against the Vite dev server (port 4175) and serves a fixture notes module through Playwright route interception, so it doesn't depend on committed content. `optimizeDeps.entries` in `vite.config.js` makes that server pre-bundle the dependencies of every source file, including lazily loaded ones, at start-up; otherwise a late re-optimisation answers stale module requests with 504 and pages never render. The spec audits the expanded sections: accessibility in both themes, keyboard use, overflow, clipboard and links.
  - `production-server.spec.js` checks the production server for content-security-policy violations, console errors, content types, security headers, deep-link reloads and 404s for missing files.
- The site projects run against the production server (`npm run serve`), the command Railway runs. `scripts/deployment/production-server.test.js` covers routing, caching, compression, path traversal, hidden files, symbolic links, malformed requests and methods.
- `scripts/quality/measure-performance.js` records bundle sizes, load, blocking time, heap and search latency under 4× CPU throttling. The results are in `docs/quality/`.

## Decisions

| Decision                                             | Rationale                                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Overlay the upstream Doxyfile instead of forking it  | Upstream changes to extraction flags flow through, and the overlay changes only what XML extraction needs.         |
| Targeted X-macro expansion                           | Recovers about 1,260 generated symbols without global expansion rewriting initialisers.                            |
| Zod at the generation boundary and in `validate`     | One validated contract; consumers need not re-validate trusted data.                                               |
| Plain JSON, sharded, without a prebuilt search index | Keeps the dataset reusable. The search implementation is a browser concern for Phase 4.                            |
| No caching of Doxygen output between commits         | Extraction takes about 4 seconds; CI caching is a Phase 6 concern.                                                 |
| No UI framework or global state library              | The browser needs one context (the dataset) and a few components; CSS Modules and tokens are enough.               |
| Custom search ranking instead of MiniSearch          | Exact and qualified C++ name matches must rank deterministically first; a linear scan is a few milliseconds.       |
| `zod/mini` instead of full Zod                       | The same schemas with a tree-shakable API, contributing to the smaller bundle measured in Phase 5.                 |
| Label inherited documentation instead of hiding it   | The text is real rippled documentation, but readers must know which method wrote it.                               |
| `useResource` instead of a data-fetching library     | Loading is a small number of immutable, cached files; a race-safe hook covers it.                                  |
| Raw pathname for symbol routes                       | Preserves the published percent-encoding that route parameters would decode.                                       |
| Ship rippled's ISC licence inside every dataset      | Datasets contain rippled documentation comments, so the licence travels with them.                                 |
| The dataset is committed to git                      | Deployments build from a reviewed commit without regenerating documentation; dataset updates are reviewable diffs. |
| Railway CLI uploads instead of a GitHub connection   | Pushing can never change the live site, and Railway never needs access to the GitHub account.                      |
| A dependency-free Node server instead of Caddy       | Same behaviour locally and on Railway, tested by Vitest and Playwright; allow-list serving from memory.            |
| Client-rendered metadata instead of pre-rendering    | Google renders the application; pre-rendering thousands of pages would multiply server memory and startup work.    |
| Server 404s from the search index already in memory  | Real 404s avoid soft-404 indexing; sharing `resolveSymbolPath()` keeps the server and browser in agreement.        |
