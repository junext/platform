# @junext/dev

Lokální vývojové a release kontroly pro aplikace používající `@junext/*`. Balíček neobsahuje runtime závislosti aplikace a nevyžaduje Cloudflare účet.

## Přepnutí na lokální platformu

Aplikace musí mít `@junext/dev` a používané `@junext/*` packages v `dependencies`, `devDependencies`, `optionalDependencies` nebo `peerDependencies`.

```json
{
  "scripts": {
    "dev": "nuxt dev",
    "dev:local": "dev-local-links && nuxt dev",
    "dev:npm": "pnpm install --force && nuxt dev",
    "check:release": "dev-check"
  }
}
```

`dev-local-links` hledá lokální checkout ve `../platform`, včetně `packages/*` a `adapters/*`, a symlinkuje jen odpovídající přímé `@junext/*` závislosti do `node_modules`. Jinou cestu lze zadat přes `JUNEXT_PLATFORM_PATH`; relativní cesta se vyhodnocuje od kořene aplikace. Nainstalované cílové položky v `node_modules` se při vytvoření odkazu nahradí lokálními symlinky. `dev:npm` přes `pnpm install --force` obnoví standardní instalované závislosti.

## Kontrola před nasazením

`dev-check` spouštěj z kořene aplikace. Kontroluje přímé `@junext/*` dependency specifiers i lockfile: odmítá lokální odkazy a testovací/prerelease verze. Nakonec ověří, že `pnpm install --frozen-lockfile --lockfile-only` projde bez změny lockfile. Neprovádí build ani deployment.
