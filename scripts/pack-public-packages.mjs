import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const packageDirectories = [
  'packages/api',
  'packages/auth',
  'packages/cms',
  'packages/contracts',
  'packages/database',
  'packages/dev',
  'packages/engine',
  'packages/gateway',
  'adapters/cms-d1',
]
const legalFiles = ['LICENSE', 'NOTICE']
const rootLegalPaths = legalFiles.map((name) => join(root, name))
const dryRun = process.argv.includes('--dry-run')
const destinationArgument = process.argv.indexOf('--dest')
const destination =
  destinationArgument >= 0
    ? resolve(root, process.argv[destinationArgument + 1] ?? '')
    : join(root, '.release-pack')

if (destinationArgument >= 0 && !process.argv[destinationArgument + 1]) {
  throw new Error('Expected a directory after --dest.')
}

for (const path of rootLegalPaths) {
  if (!existsSync(path)) throw new Error(`Missing root legal file: ${path}`)
}

function run(command, args, cwd, encoding = 'utf8') {
  const result = spawnSync(command, args, { cwd, encoding, maxBuffer: 8 * 1024 * 1024 })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} failed in ${cwd}\n${result.stderr?.toString?.() ?? result.stderr ?? ''}`,
    )
  }
  return result.stdout
}

function runPnpm(args, cwd, encoding = 'utf8') {
  const pnpmExecPath = process.env.npm_execpath
  const isJavaScriptEntry = pnpmExecPath && /\.(?:cjs|mjs|js)$/.test(pnpmExecPath)
  const command = isJavaScriptEntry ? process.execPath : (pnpmExecPath ?? 'pnpm')
  return run(command, [...(isJavaScriptEntry ? [pnpmExecPath] : []), ...args], cwd, encoding)
}

function verifyManifest(manifest, packageDirectory, expectedName, expectedVersion) {
  if (expectedName && manifest.name !== expectedName) {
    throw new Error(
      `${packageDirectory}: packed name ${manifest.name} does not match ${expectedName}`,
    )
  }
  if (expectedVersion && manifest.version !== expectedVersion) {
    throw new Error(
      `${packageDirectory}: packed version ${manifest.version} does not match ${expectedVersion}`,
    )
  }
  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ]) {
    for (const [name, version] of Object.entries(manifest[field] ?? {})) {
      if (version.startsWith('workspace:')) {
        throw new Error(`${packageDirectory}: packed ${field}.${name} still uses ${version}`)
      }
    }
  }
}

function verifyDryRun(packageDirectory, packageManifest) {
  const output = runPnpm(['pack', '--dry-run', '--json'], packageDirectory)
  const result = JSON.parse(output)
  verifyManifest(result.manifest, packageDirectory, packageManifest.name, packageManifest.version)
  const files = result.files?.map(({ path }) => path) ?? []
  for (const legalFile of legalFiles) {
    if (!files.some((path) => path === legalFile || path.endsWith(`/${legalFile}`))) {
      throw new Error(`${packageDirectory}: pnpm pack dry-run omits ${legalFile}`)
    }
  }
  console.log(
    `pnpm pack --dry-run: ${packageDirectory} includes LICENSE and NOTICE; manifest has no workspace dependencies`,
  )
}

function verifyTarball(archivePath, packageDirectory, release, legalContents) {
  if (!existsSync(archivePath)) {
    throw new Error(`${packageDirectory}: changesets pack did not create ${release.tarball.path}`)
  }

  const manifestOutput = run('tar', ['-xOf', archivePath, 'package/package.json'], root)
  verifyManifest(JSON.parse(manifestOutput), packageDirectory, release.name, release.version)

  for (let index = 0; index < legalFiles.length; index += 1) {
    const path = `package/${legalFiles[index]}`
    const actual = run('tar', ['-xOf', archivePath, path], root, null)
    if (!actual.equals(legalContents[index])) {
      throw new Error(`${packageDirectory}: ${path} differs from the root file`)
    }
  }

  const integrity = `sha256-${createHash('sha256').update(readFileSync(archivePath)).digest('base64')}`
  if (release.tarball.integrity !== integrity) {
    throw new Error(`${packageDirectory}: tarball integrity does not match publish-plan.json`)
  }

  console.log(
    `changesets pack: ${release.name}@${release.version}; LICENSE, NOTICE, and publish-plan integrity verified`,
  )
}

const packageDetails = packageDirectories.map((relativeDirectory) => {
  const packageDirectory = join(root, relativeDirectory)
  const packageManifest = JSON.parse(readFileSync(join(packageDirectory, 'package.json'), 'utf8'))
  if (packageManifest.license !== 'Apache-2.0') {
    throw new Error(`${relativeDirectory}: package.json must declare license Apache-2.0`)
  }
  if (packageManifest.private === true) {
    throw new Error(`${relativeDirectory}: publishable package must not be private`)
  }
  for (const legalFile of legalFiles) {
    if (!packageManifest.files?.includes(legalFile)) {
      throw new Error(`${relativeDirectory}: package.json files must include ${legalFile}`)
    }
  }
  return { relativeDirectory, packageDirectory, packageManifest }
})

const legalContents = rootLegalPaths.map((path) => readFileSync(path))
const stagedPaths = []

try {
  if (dryRun) {
    for (const detail of packageDetails) {
      try {
        for (let index = 0; index < legalFiles.length; index += 1) {
          const stagedPath = join(detail.packageDirectory, legalFiles[index])
          if (existsSync(stagedPath)) {
            throw new Error(`${stagedPath} already exists; refusing to overwrite it`)
          }
          copyFileSync(rootLegalPaths[index], stagedPath)
          stagedPaths.push(stagedPath)
        }
        verifyDryRun(detail.packageDirectory, detail.packageManifest)
      } finally {
        for (const stagedPath of stagedPaths.splice(0)) rmSync(stagedPath, { force: true })
      }
    }
  } else {
    for (const detail of packageDetails) {
      for (let index = 0; index < legalFiles.length; index += 1) {
        const stagedPath = join(detail.packageDirectory, legalFiles[index])
        if (existsSync(stagedPath)) {
          throw new Error(`${stagedPath} already exists; refusing to overwrite it`)
        }
        copyFileSync(rootLegalPaths[index], stagedPath)
        stagedPaths.push(stagedPath)
      }
    }

    mkdirSync(destination, { recursive: true })
    runPnpm(['exec', 'changeset', 'pack', '--out-dir', destination], root)

    const publishPlanPath = join(destination, 'publish-plan.json')
    if (!existsSync(publishPlanPath)) {
      throw new Error(`changesets pack did not create ${publishPlanPath}`)
    }
    const publishPlan = JSON.parse(readFileSync(publishPlanPath, 'utf8'))
    if (publishPlan.version !== 1 || !Array.isArray(publishPlan.plan)) {
      throw new Error(`Invalid changesets publish plan: ${publishPlanPath}`)
    }

    const packagesByName = new Map(
      packageDetails.map((detail) => [detail.packageManifest.name, detail]),
    )
    const releases = publishPlan.plan.flat().filter((release) => release.kind === 'publish')
    for (const release of releases) {
      const detail = packagesByName.get(release.name)
      if (!detail) throw new Error(`Publish plan contains an unknown package: ${release.name}`)
      if (release.version !== detail.packageManifest.version) {
        throw new Error(
          `${release.name}: publish plan version ${release.version} does not match package.json ${detail.packageManifest.version}`,
        )
      }
      if (!release.tarball?.path || !release.tarball?.integrity) {
        throw new Error(`${release.name}@${release.version}: publish plan omits tarball metadata`)
      }
      verifyTarball(
        resolve(destination, release.tarball.path),
        detail.relativeDirectory,
        release,
        legalContents,
      )
    }
    console.log(
      `Created ${publishPlanPath} with ${releases.length} package(s) for Changesets publish.`,
    )
  }
} finally {
  for (const stagedPath of stagedPaths) rmSync(stagedPath, { force: true })
}
