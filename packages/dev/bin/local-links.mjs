#!/usr/bin/env node
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'

// The command is expected to run from the consuming app's root.
const projectRoot = process.cwd()
// Allow non-sibling checkouts while keeping ../platform as the zero-config default.
const platformPath = resolve(projectRoot, process.env.JUNEXT_PLATFORM_PATH ?? '../platform')
const manifestPath = join(projectRoot, 'package.json')

if (!existsSync(manifestPath)) {
  console.error(`package.json not found in ${projectRoot}`)
  process.exit(1)
}

const projectManifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const dependencies = {
  ...projectManifest.dependencies,
  ...projectManifest.devDependencies,
  ...projectManifest.optionalDependencies,
  ...projectManifest.peerDependencies,
}
// Only replace packages the app declares directly; leave unrelated installs untouched.
const junextDependencies = Object.keys(dependencies).filter((name) => name.startsWith('@junext/'))

if (junextDependencies.length === 0) {
  console.log('No @junext dependencies found in package.json')
  process.exit(0)
}

if (!existsSync(join(platformPath, 'package.json'))) {
  console.error(
    `Junext Platform checkout not found at ${platformPath}. Set JUNEXT_PLATFORM_PATH to its local path.`,
  )
  process.exit(1)
}

// Index source packages by their manifest name across platform packages and adapters.
const localPackages = new Map()
for (const directory of ['packages', 'adapters']) {
  const sourceDirectory = join(platformPath, directory)
  if (!existsSync(sourceDirectory)) continue

  for (const entry of readdirSync(sourceDirectory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const packagePath = join(sourceDirectory, entry.name)
    const sourceManifestPath = join(packagePath, 'package.json')
    if (!existsSync(sourceManifestPath)) continue

    const sourceManifest = JSON.parse(readFileSync(sourceManifestPath, 'utf8'))
    if (typeof sourceManifest.name === 'string') localPackages.set(sourceManifest.name, packagePath)
  }
}

// Replace installed package entries with symlinks to the matching local source directories.
let linkedCount = 0
for (const name of junextDependencies) {
  const packagePath = localPackages.get(name)
  if (!packagePath) continue

  const targetPath = join(projectRoot, 'node_modules', name)
  mkdirSync(dirname(targetPath), { recursive: true })
  try {
    // This path is inside the consumer's node_modules; remove only the package being relinked.
    lstatSync(targetPath)
    rmSync(targetPath, { recursive: true, force: true })
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }

  // Windows needs a junction; POSIX platforms use a directory symlink.
  symlinkSync(packagePath, targetPath, process.platform === 'win32' ? 'junction' : 'dir')
  console.log(`${name} -> ${packagePath}`)
  linkedCount += 1
}

if (linkedCount === 0) {
  console.log(`No matching local packages found in ${platformPath}`)
}
