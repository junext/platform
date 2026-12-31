# Changesets

Create a changeset for every user-visible package change with `pnpm changeset`. Review the selected package names and semver bump before merging the generated release pull request.

`pnpm release:version` applies version changes and refreshes the pnpm lockfile. `pnpm release:publish` and the publish workflow send package versions to the public npm registry. The publish workflow uses npm trusted publishing after each package has its initial version and trusted publisher configured. Public npm publishing is deferred; Etapa 6 validates local tarballs only.

For temporary npm `next` releases after publishing is approved, create changesets first and run `pnpm release:next` from a clean checkout. It updates package manifests to snapshot versions and leaves those changes in the working tree; discard the checkout after testing instead of merging the snapshot versions.
