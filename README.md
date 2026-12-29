# spafnat

Website for the Société des Poètes et Artistes de France (SPAF), founded in 1958.
Live: [spafnat.com](https://spafnat.com). Content belongs to SPAF.

## Constraints and architecture

No operating budget. The administration must work for a non-technical team.
Keep Cloudflare Pages, KV and private R2 storage; no paid service or storage
migration is authorized. All public and administrative content is in French.

- React 19, React Router, TypeScript, Vite 8, Tailwind 4 and shadcn/ui.
- Browser minimum: Safari 16.4, Chrome 111 or Firefox 128 (approved for Tailwind 4).
- `src/AppRoutes.tsx` owns routes; `src/components/Layout.tsx` wraps public pages.
- `functions/api/` contains Cloudflare Pages Functions, using Web Crypto rather
  than Node APIs. `functions/env.d.ts` defines the bindings.
- KV stores sessions, best-effort limits, visitor estimates, concours category
  arrays and delegations. R2 stores PDFs, generated revue covers and congress photos.
- `src/config/documents.ts`, `concours.ts` and `delegations.ts` own shared content
  contracts. Runtime document availability comes from R2, without static fallback.
- `/api/media/*` permits only the public `documents/`, `concours/` and `congres/`
  prefixes. Administrative writes require a signed JWT and a retained KV session.
- Contact mail uses Resend. The recipient and credentials are deployment secrets.

| API | Purpose |
| --- | --- |
| `/api/gallery`, `/api/gallery/years` | Public congress archive |
| `/api/concours`, `/api/delegations` | Public managed content |
| `/api/contact`, `/api/visit` | Contact form and approximate visitor counter |
| `/api/media/*` | Public reads from permitted R2 prefixes |
| `/api/auth/*` | Login, verification and logout |
| `/api/admin/*` | Authenticated content management |

## Development and verification

Use Node 24 LTS (see `.nvmrc` or `.node-version`) and npm 10 or newer.
`npm ci --ignore-scripts` installs the pinned lockfile. `.npmrc` enforces supported
engines and disables dependency lifecycle scripts by default.
On an iCloud-synced machine, install outside the synced tree and move the finished
`node_modules` into place if conflict copies appear. Do not delete Git index
conflict copies as part of dependency repair.

```sh
npm ci --ignore-scripts
npm run check                  # all five checks below; at most eight lint warnings
npm run dev                    # frontend at localhost:8080
npm run preflight              # Cloudflare compatibility
npm run typecheck              # strict frontend, Vite config and Functions
npm run lint
npm run test:run
npm run build
npx wrangler pages dev dist --kv SPAF_KV --r2 SPAF_MEDIA
```

For an isolated UI preview, run `npm run build && node scripts/preview-local.mjs`.
Open http://127.0.0.1:4173/admin/login with `demo` / `demo`. Use sample files
only. The mock API stores changes in memory and never sends contact mail.
Restart the process to reset it. Add `--fail-gallery` to the Node command to
fail the first gallery year request. Photo filenames starting with `pause-`
or `incertain-` simulate a refused or unconfirmed first upload respectively.
This preview tests the UI with fixtures. It does not exercise Cloudflare,
real authentication, storage or rate limits.

In **Documents**, upload a sample registration PDF with a date and place.
The congress page reads both from the registration object's R2 metadata.
Existing PDFs without metadata need a one-time date and place entry if still
current. Missing or past events show the waiting message after midnight in Paris.
**Informations générales** edits public contact details, counts and prices
in one KV record (`association:settings`). Changes can take time to propagate.
The public page falls back to bundled defaults on a cold read failure. The admin
requires a successful read. Contact form delivery remains separately configured.

Vite alone does not serve the API. The Cloudflare command uses local storage;
use a separate `--persist-to` directory for isolated tests. Never exercise the
contact form's successful send path against production as a routine check.

All five verification commands must pass before committing. Lint currently has
eight existing Fast Refresh warnings. The main bundle still triggers Vite's
500 kB warning; reducing it is separate performance work.

Configure Production and Preview bindings/secrets separately in the Cloudflare
Dashboard. `wrangler.toml` contains local-development settings, not proof of
production configuration. Keep `.dev.vars` untracked. Set `ALLOWED_ORIGINS`
explicitly per deployment; production should use
`https://spafnat.com,https://www.spafnat.com`.

Before release, use the Pages dashboard to check that private preview URLs
require sign-in, that preview KV and R2 resources are separate, and that
preview cannot deliver production mail. Check the production Pages hostname
as well as both custom domains for equivalent API protections. Record which
hostnames enforce blocking and which only log requests. A successful static
build check says nothing about these settings.

## Local secrets and password setup

Keep `.dev.vars` untracked and use separate Production/Preview credentials.
`cp -n .dev.vars.example .dev.vars` preserves an existing local file.
Generate a JWT key with `openssl rand -base64 32` and replace the existing single
`JWT_SECRET` entry; do not append duplicate keys.

```sh
node --import tsx/esm scripts/generate-password-hash.ts
```

Use a unique password of at least 16 characters saved in your password manager.
The helper uses a hidden terminal prompt and prints only `ADMIN_PASSWORD_HASH=...`.
Replace the existing single hash entry locally or in the intended Dashboard
environment. Never put a password in command arguments. Automation may supply
stdin; the helper removes one trailing newline and caps input at 1,024 UTF-8 bytes.
PBKDF2 settings and server authentication behavior are unchanged.

## Storage and security boundaries

JSON bodies are limited while streaming. Multipart bodies have a bounded total
allowance that includes framing and the optional cover; each main file remains
limited to 5 MiB and each cover to 2 MiB. Documents and concours accept PDFs;
photos accept JPEG/PNG/WebP. MIME, extension and magic bytes must agree.

Revue covers carry the source PDF's unique upload version. GET and HEAD refuse
mismatched or legacy unversioned covers, allowing the existing PDF-rendering
fallback. A new PDF removes its old cover first; failed cover generation or
storage cannot silently reuse the previous issue's image. Normal replacement
uploads create versioned covers. Existing PDFs need no migration.

Both public fallback covers and admin-generated covers use `src/lib/pdf-cover-renderer.ts`.
Canvas dimensions are at most 2,048 pixels per side and 2,000,000 pixels in total,
with no minimum scale that defeats those limits. A 15-second elapsed deadline spans
loading, first-page rendering and encoding. Cancellation cancels the render task,
destroys the PDF.js loading task, directly terminates its dedicated native browser
worker and clears the canvas; asynchronous teardown cannot hold the
caller open indefinitely. These are application bounds, not a total PDF decoder
memory guarantee or a preemptive browser CPU limit.

Public consumers share in-flight covers. Leaving one view releases its interest;
only the last cancellation stops shared work. Failed/cancelled work is not cached.
Admin navigation aborts cover preparation and prevents a subsequent upload or
fallback toast. The existing no-cover fallback still applies to ordinary rendering
failures. No Cloudflare Workers, storage, quota or KV architecture changes are involved.

Public concours reads fetch the three canonical category keys in parallel.
The retired `concours:all` KV key is ignored and can be left in place. Public
reads never rebuild or write it. Failed R2 deletions preserve concours metadata
for retry; missing R2 objects can be deleted again safely.

All R2 listing endpoints follow cursors through `functions/lib/r2.ts` and request
custom metadata directly where needed. New photo/concours objects use conditional R2 writes
with a unique-name retry, so concurrent identical filenames cannot overwrite each other.
Listings fail visibly above 10,000 objects,
50 pages or a stalled cursor; they never return a silent partial archive.

`functions/api/_middleware.ts` applies security headers to every API response,
including errors. Auth/admin responses additionally use `Cache-Control: no-store`.
Static pages retain `public/_headers`; the contract test compares the policies
and discovers all API routes. Generated Worker routes include only `/api/*`, so
this middleware does not turn static page visits into Function invocations.
Cloudflare documents that [_headers does not cover Function responses](https://developers.cloudflare.com/pages/configuration/headers/).

All admin API requests bypass the browser HTTP cache, including public list URLs
used after uploads/deletions. Document and concours hooks revalidate on focus.
Gallery metadata expires after
one minute and local photo mutations invalidate the affected year's cache.
Late requests cannot restore invalidated cache entries or overwrite a different
selected year. Public gallery HTTP/CDN caching still allows bounded staleness;
local invalidation does not promise immediate cross-device updates.

## PDF cover and setup safety release, 9 November 2026

Commits `002aae6` (bounded PDF cover work) and `3c5813b` (safe password setup)
merged through [PR #20](https://github.com/j0shcd/spafnat/pull/20) as `f857e49`.
The PR and exact merge passed Quality and CodeQL:
[main Quality](https://github.com/j0shcd/spafnat/actions/runs/42606778280),
[main CodeQL](https://github.com/j0shcd/spafnat/actions/runs/42606778317).
Local verification passed all five checks and 395 tests with eight existing lint
warnings. Real local PDF.js rendering under production CSP, direct termination of
stalled workers, hidden terminal input and six deliberate regression reversions
were verified before publication. No production login, upload or email send ran.

The Cloudflare Pages check reported success for `f857e49`, with
[deployment receipt](https://dash.cloudflare.com/?to=/0efeed038b2c548dda7e2022753d6131/pages/view/spafnat/de214aea-a209-4378-98d6-12bfec49472d).
The initial automated receipt request returned HTTP 403. Follow-up read-only GETs
with a normal browser user agent returned HTTP 200 from both
[spafnat.com/build-info.json](https://spafnat.com/build-info.json) and
[spafnat.pages.dev/build-info.json](https://spafnat.pages.dev/build-info.json), each
reporting the exact merge SHA `f857e49b95c33034d7e6c66792ce6f8cfc2c63d9` and
Node 24.22.1. This verifies the public static revision; authenticated Functions and
production PDF interactions were not exercised. The zero-cost architecture, KV
behavior, credentials and Cloudflare settings are unchanged. Historical audit gaps are not closed by this
release. The merged branch was deleted locally and remotely; pre-existing
untracked files were preserved.

In November's local engine verification, the worker reduced a 198,165-byte PDF
to 60,641 bytes and preserved its page, text, form value, link and bookmark.
It refused encrypted, signature-bearing and malformed fixtures.

## Maintainability and security audit, 22 October 2026

Scope: the entire checkout, not only recent changes. Three independent read-only
review agents applied Thermo-Nuclear, Ponytail and Matt Pocock reviews. The Matt
review used project documentation as its spec, with separate Standards and Spec
reviewers. The owner explicitly rejected a storage/platform migration because
zero operating cost remains a hard constraint.

### Confirmed findings and disposition

| Severity | Baseline failure | Result |
| --- | --- | --- |
| P1 | Parallel login/contact requests bypass KV read-then-write limits. Ten parallel login attempts left a count of one; ten contact requests could all send. | **Retained limitation**; no atomic distributed limit is claimed. See below. |
| P1 | A late public concours read restores an obsolete aggregate indefinitely. | Fixed by deleting the persistent derived-cache mechanism and invalidation code. |
| P1 | JSON guard buffers an unlimited streamed body before checking its size. | Fixed with a shared byte-bounded reader that cancels on overflow. |
| P2 | A valid image can overwrite a PDF document slot; a PDF can enter the photo gallery. | Fixed at the upload destination boundary, before any storage write. |
| P2 | Multipart framing and optional covers make permitted 5 MiB files fail. | Fixed with separate request and per-file limits in both upload handlers. |
| P2 | Failed R2 deletion returns success, removes the listing and leaves a public orphan. | Fixed: storage failure returns an error and retains metadata. |
| P2 | Replacing a revue can display the old issue's cover. | Fixed: remove old derivatives and enforce the unique PDF/cover version relationship on GET and HEAD. |
| P2 | Whole-array concours/delegation saves overwrite concurrent changes. | **Retained limitation** of the selected KV design. |
| P2 | Concurrent uploads with the same filename can overwrite each other between the existence check and write. | Fixed with conditional R2 creation and one unique-name retry, verified against the local R2 runtime. |
| P2 | First-page-only R2 listings hide later files; admin listing also performs one HEAD per file. | Fixed with bounded cursor traversal and included custom metadata. |
| P2 | A late photo request replaces the list for a different selected year. | Fixed with year and request identity checks. |
| P2 | Gallery metadata remains cached for the entire tab lifetime. | Fixed with expiry and mutation invalidation, including protection against late cache restoration. |
| P2 | Document and concours focus handlers retain stale state for five minutes. | Fixed: focus bypasses recent caches; concours bypasses HTTP cache too. |
| P2 | Object-prototype names such as `constructor` pass concours category checks. | Fixed with one shared own-property category validator at every endpoint. |
| P2 | API responses lack the static security-header policy. | Fixed centrally, with a discovered-route contract test and no-store auth/admin responses. |
| P2 | Default contact policy trusts unrelated `*.pages.dev` origins and excludes the actual production domain. | Fixed: defaults permit SPAF domains and its own previews. Explicit allowlists still take priority; Origin is not bot authentication. |
| Maintainability | Domain models are independently declared in multiple consumers; normal typecheck does not inspect frontend source. | Reused canonical models and made the normal check compile strict frontend source, Vite configuration and Functions. |

### Matt Pocock: Standards

After session verification the admin middleware shares a burst of 600 write
attempts across the single account’s sessions within each running isolate. A
full allowance covers uploading, deleting and replacing 180 photos plus 60
edits. One attempt refills per second. Rejected writes return HTTP 429 with Retry-After in seconds.
Reads remain available. Failed attempts count, so larger batches can run out of
allowance. Photo uploads and deletions keep the editor informed while waiting
one second to repeat a write denied before dispatch. This happens once only
when the middleware confirms the write never started and the session is
unchanged. Lost responses, unmarked errors and other writes never trigger
automatic resubmission. Batch summaries count unresolved items as failures. No extra KV or R2 writes are required.

### Matt Pocock: Spec

Four baseline findings, all fixed: document focus refresh, concours focus refresh,
failed concours deletion losing retry access, and permanent stale aggregate data.
The spec sources were the maintained task list's availability, deletion and
canonical-order contracts. Worst baseline Spec issue: false successful deletion.

Standards: **1 retained finding**. Spec: **4 findings fixed**.

### Risks retained under the zero-cost constraint

- **KV concurrency:** login/contact limits are best effort. Concurrent edits can
  lose changes; session revocation can take time to propagate; the visitor count
  is approximate and can lose increments. Use one admin tab and wait for each mutation to finish;
  that is an operating precaution, not a server guarantee. No in-process lock is
  presented as a distributed fix. [Cloudflare's KV consistency contract](https://developers.cloudflare.com/kv/concepts/how-kv-works/)
  and [concurrent-write warning](https://developers.cloudflare.com/kv/api/write-key-value-pairs/)
  explain these boundaries.
- **Admin quotas:** each isolate starts with its own full allowance. Restarts
  or distributed traffic can exceed the local limit. The global quota remains
  unresolved. Verify any edge rules independently before relying on them.
- **Deployment evidence:** production bindings, permissions, secrets, billing,
  remote archive contents, deployed revision and deployed headers were not audited.
  No production data, mail, accounts or infrastructure were changed. The existing
  SPA `_redirects` rule is ignored by current Wrangler as redundant/looping; local
  Pages automatic SPA fallback still served `/congres` and `/admin/login` correctly.

### Verification and next step

The separate security-audit verification passed 305 tests in 20 files, including 122 new regression/contract assertions.
Reintroducing the baseline defects produced 120 failures across the three added
suites; all fixes were then restored. Independent follow-up reviewers found no
new substantive blockers. Strict typechecks, lint (zero errors/eight existing
warnings), preflight, frontend build and Pages Functions compilation passed.
An isolated local Cloudflare run checked ten HTTP responses: unauthorized admin
and verification, rejected contact origin, oversized login, blocked private media,
public lists, inherited category rejection and two SPA routes. Headers and status
codes matched expectations. A separate live local R2 check preserved both payloads
from simultaneous identical filenames. No successful email send or production write ran.

Tests own the durable evidence: `src/tests/audit-boundaries.test.ts`,
`audit-freshness.test.tsx`, `api-security-contract.test.ts`, existing routing/admin
suites and the lockfile. Temporary logs are supplementary and are not needed to
restart the work.

The combined release includes those four security commits and the photo/PDF
compression and printable-guide changes. All 338 tests, strict typechecks,
preflight and build pass; lint retains the same eight warnings. The API policy
now matches the static WebAssembly permission required by PDF compression;
the existing policy contract failed 96 cases before that correction. Three
independent GPT-6.1 Sol reviewers at medium effort found no new integration
findings across Thermo-Nuclear, Ponytail and Matt Pocock Standards/Spec.
Ten isolated local Cloudflare API checks passed, covering streamed request limits,
destination validation, full-size multipart uploads, cover replacement, filename
collisions and canonical concours reads. A browser run through those handlers
reduced a 7,814,566-byte PDF to 3,044,935 bytes with text, form, link, bookmark and
linked cover preserved; a 55,323,807-byte photo became a 3,476,141-byte JPEG,
and a small photo remained unchanged.

Next bounded step: release local `main` through the existing Cloudflare process
when authorized, then verify the deployed revision, headers, admin file
replacement/deletion and preview/production separation. No push or deployment
was performed. Storage changes remain out of scope. HEIC support was declined;
no decoder dependency or implementation remains. See [the task list](project-notes/TODO.md)
for release status and [maintenance guidance](user_guides/MAINTENANCE.md) for
operational instructions.

## Dependency maintenance

Dependency updates follow [the shared standard](https://github.com/j0shcd/agent-setup/blob/main/skills/env-guardian/references/dependency-security.md).

Keep TypeScript within typescript-eslint's peer range and match `@types/node`
to the Node 24 runtime. Review both constraints when considering major updates.
Use `npm run check` and exercise the affected product flows locally.
The check allows the eight existing Fast Refresh warnings. The React hooks
linter defers `set-state-in-effect` for the existing fetch and subscription effects.

`Quality / Code and tests` runs the five project checks and compiles Cloudflare
Functions. CodeQL scans JavaScript and TypeScript. Cloudflare Pages deploys
through its Git integration. Vite emits `build-info.json` with the build Node
version and revision from `CF_PAGES_COMMIT_SHA` or `GITHUB_SHA`.

Vendored WASM package `@spaf/qpdf-engine@12.4.2-spaf.1` uses upstream [qpdf 12.4.2](https://github.com/qpdf/qpdf/tree/v12.4.2), [zlib 1.3.2 with backport](https://github.com/madler/zlib/commit/df84af25dc1942490e1d1c899a07619152a46148), and [IJG libjpeg 9f](https://ijg.org/).

The [PDF engine rebuild workflow](.github/workflows/pdf-engine.yml) builds the
package. The app loads self-hosted worker and WASM assets after confirmation.
License notices ship under `/pdf-engine/`. Exercise the PDF protection fixtures
when changing the engine. See the [maintenance guide](user_guides/MAINTENANCE.md)
for compression and browser resource limits.
