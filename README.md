# Platform

A reusable development platform and source foundation for standalone websites and e-commerce applications. `platform` is not deployed to Cloudflare and does not have its own production Worker or production Cloudflare resources. Standalone applications such as `homepage` are deployed as Cloudflare Workers with Workers Assets; Cloudflare Pages is not a target platform.

This repository contains the implementation of the shared platform. Stages 1 through 5 provide a pnpm workspace, the `@junext/engine` Nuxt layer, API contracts, a dispatcher and client, D1/CMS, Better Auth, and a local CMS administration foundation. Stage 6 validates package tarballs in an external Nuxt consumer; the public npm release is deferred. Cloudflare configuration, deployment workflows, Workers, and application-specific bindings belong in the repositories of the applications that use the platform.

## Approved Technology Choices

- Nuxt 4 + Vue 3 + Nuxt UI 4.
- Nitro as the server runtime, with H3 as the HTTP layer used through Nitro.
- Standalone applications use Cloudflare Module Workers with Workers Assets and the Nitro `cloudflare_module` preset. The platform Nuxt layer provides this integration; `apps/playground` verifies it locally only. D1 requires an ES Modules Worker. The historical `cloudflare` preset is not used.
- Cloudflare D1 + Drizzle ORM, KV only for suitable non-critical data or caching, and R2 for files.
- TypeScript + Zod and a pnpm workspace.
- Better Auth 1.7.32 with native D1 session storage; CMS roles and permissions are checked on the server. Sign-up is disabled by default in consumer applications.
- Platform repository `github.com/junext/platform`, test website repository `github.com/junext/homepage`, package scope `@junext/*`.

## Core Boundaries

- Each standalone application has its own Nuxt/Nitro Worker, production data, and bindings. `platform` and its playground are not deployed.
- SSR calls application services directly. Browsers and external clients use the versioned HTTP API at `/api/v1`.
- API contracts have a single source of truth. The preferred integration is one Nuxt/H3 catch-all handler and a dispatcher over the contract registry.
- Domain packages do not import Nuxt, Nitro, H3, or database implementations.
- CMS defines repository ports; `adapters/cms-d1` implements them with Drizzle and D1.
- KV is not used for Better Auth secondary storage, sessions that require strong consistency, or atomic security operations.
- The platform provides a disabled-by-default, one-shot Initial Admin Bootstrap for a verified, signed-in user and an app-owned secret. There is no general public role-change API.
- Email verification and password reset use a shared provider-neutral port. The consumer application chooses the specific email provider, secret, and administrator account.
- Better Auth endpoints use D1-backed rate limiting. KV is not used for authentication or rate-limit storage.

## Local Commands

- `pnpm install` — installs workspace dependencies.
- `pnpm dev` — starts the playground in the Nuxt dev server.
- `pnpm test` — runs contract/unit tests and Nuxt/H3 integration tests.
- `pnpm check` — runs linting, formatting checks, type checking, and the build.
- `pnpm preview` — builds the playground and starts a local Cloudflare Worker runtime.
- `pnpm db:generate` — generates an SQL migration from the Drizzle schema without accessing Cloudflare.
- `pnpm db:migrate:local` — applies migrations only to the local Wrangler D1 database.
- `pnpm db:seed:local` — inserts local playground content for public SSR and navigation only.
- `pnpm --filter @junext/playground cf-typegen` — generates binding/runtime types from the Nitro output after a build.
- `pnpm changeset` — prepares a SemVer changeset for a package change.
- `pnpm release:version` — applies prepared changesets and updates the pnpm lockfile.
- `pnpm release:pack:dry-run` — runs `pnpm pack --dry-run` for all nine public packages and checks `LICENSE`, `NOTICE`, and removal of `workspace:` dependencies.
- `pnpm release:pack` — creates a Changesets publish plan and package tarballs; root legal files are temporarily staged into package directories and each tarball is checked for legal files, workspace dependencies, and plan integrity.
- `pnpm release:next` — a prepared process for a future snapshot release under the npm `next` dist-tag; it requires npm authentication and changes package versions in the working tree.
- `@junext/dev` provides `dev-local-links` to switch direct `@junext/*` dependencies to a local platform checkout, and `dev-check` to check the production package manifest and pnpm lockfile.
- `pnpm release:publish` and `.github/workflows/publish.yml` are ready for a future approved release. npm publication and snapshot releases remain deferred; the first release will be handled separately.

Before the first `pnpm preview`, create `apps/playground/.dev.vars` from `.dev.vars.example` and set a new `BETTER_AUTH_SECRET` of at least 32 characters. The playground uses a local console email adapter that prints verification and reset links to the local Worker log. Local sign-up is enabled only in `wrangler.jsonc`; new accounts receive the `viewer` role. Initial Admin Bootstrap remains disabled until `JUNEXT_INITIAL_ADMIN_SECRET` is set; the route requires a verified session and a one-time bearer secret. The bootstrap secret is not prefilled for local smoke tests. The consumer application owns secure secret setup and onboarding for the account that will use the bootstrap.
