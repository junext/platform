#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

// Resolve all checks from the consuming application's root, where its package files live.
const projectRoot = process.cwd()
const errors = []
const manifestPath = `${projectRoot}/package.json`
const lockfilePath = `${projectRoot}/pnpm-lock.yaml`

if (!existsSync(manifestPath)) {
  console.error(`package.json not found in ${projectRoot}`)
  process.exit(1)
}
if (!existsSync(lockfilePath)) {
  console.error(`pnpm-lock.yaml not found in ${projectRoot}`)
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
// Include every dependency section that can place a Junext package in the app's install graph.
const dependencies = {
  ...manifest.dependencies,
  ...manifest.devDependencies,
  ...manifest.optionalDependencies,
  ...manifest.peerDependencies,
}

// npm aliases hide their selected version after the final @ sign.
function versionSelector(value) {
  const alias = value.match(/^npm:.+@([^@]+)$/)
  return alias?.[1] ?? value
}

// Reject moving dist-tags and prerelease versions before a consumer deployment.
function isTestVersion(value) {
  const selector = versionSelector(value)
  return (
    selector === 'next' ||
    /(?:^|[-.])(?:next|canary|alpha|beta|rc|dev|preview)(?:$|[-.])/iu.test(selector) ||
    /^\d+\.\d+\.\d+-/u.test(selector)
  )
}

// Catch local workspace/file links and unstable versions declared by the app.
for (const [name, version] of Object.entries(dependencies)) {
  if (!name.startsWith('@junext/')) continue
  if (/^(?:workspace|file|link|portal):/u.test(version)) {
    errors.push(`${name}: local dependency link ${version}`)
  }
  if (isTestVersion(version)) errors.push(`${name}: pre-release version ${version}`)
}

// Inspect resolved lockfile entries too, so transitive Junext packages are covered.
const lockfile = readFileSync(lockfilePath, 'utf8')
const lockedPackages = lockfile.match(/@junext\/[\w.-]+@[^\s'"()]+/gu) ?? []
for (const entry of new Set(lockedPackages)) {
  const version = entry.slice(entry.lastIndexOf('@') + 1).replace(/[:(].*$/u, '')
  if (isTestVersion(version)) errors.push(`lockfile contains a pre-release version ${entry}`)
}

// Reuse the active pnpm executable when the CLI was launched through pnpm/Corepack.
const pnpmExecPath = process.env.npm_execpath
const isPnpmExecutable = pnpmExecPath && /pnpm/iu.test(basename(pnpmExecPath))
const isJavaScriptEntry = isPnpmExecutable && /\.(?:cjs|mjs|js)$/iu.test(pnpmExecPath)
const command = isPnpmExecutable ? (isJavaScriptEntry ? process.execPath : pnpmExecPath) : 'pnpm'
const args = [
  ...(isJavaScriptEntry ? [pnpmExecPath] : []),
  'install',
  '--frozen-lockfile',
  '--lockfile-only',
  '--ignore-scripts',
]
// Frozen, lockfile-only validation must not rewrite dependencies or run lifecycle scripts.
const install = spawnSync(command, args, { cwd: projectRoot, encoding: 'utf8' })
if (install.error || install.status !== 0) {
  errors.push(
    `pnpm lockfile check failed:\n${install.stderr ?? install.error?.message ?? ''}${install.stdout ?? ''}`,
  )
}

if (errors.length > 0) {
  console.error(errors.map((error) => `✗ ${error}`).join('\n'))
  process.exit(1)
}
console.log('✓ Package manifest and lockfile checks passed')
