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

function verifyManifest(manifest, packageDirectory) {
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

function verifyDryRun(packageDirectory) {
  const output = runPnpm(['pack', '--dry-run', '--json'], packageDirectory)
  const result = JSON.parse(output)
  verifyManifest(result.manifest, packageDirectory)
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

function verifyTarball(archivePath, packageDirectory, legalContents) {
  const manifestOutput = run('tar', ['-xOf', archivePath, 'package/package.json'], root)
  verifyManifest(JSON.parse(manifestOutput), packageDirectory)
  for (let index = 0; index < legalFiles.length; index += 1) {
    const path = `package/${legalFiles[index]}`
    const actual = run('tar', ['-xOf', archivePath, path], root, null)
    if (!actual.equals(legalContents[index])) {
      throw new Error(`${packageDirectory}: ${path} differs from the root file`)
    }
  }
  console.log(
    `pnpm pack: ${packageDirectory} manifest has no workspace dependencies; LICENSE and NOTICE match root`,
  )
}

const legalContents = rootLegalPaths.map((path) => readFileSync(path))

for (const relativeDirectory of packageDirectories) {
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
  const stagedPaths = []
  try {
    for (let index = 0; index < legalFiles.length; index += 1) {
      const stagedPath = join(packageDirectory, legalFiles[index])
      if (existsSync(stagedPath)) {
        throw new Error(`${stagedPath} already exists; refusing to overwrite it`)
      }
      copyFileSync(rootLegalPaths[index], stagedPath)
      stagedPaths.push(stagedPath)
    }

    if (dryRun) {
      verifyDryRun(packageDirectory)
      continue
    }

    mkdirSync(destination, { recursive: true })
    runPnpm(['pack', '--pack-destination', destination], packageDirectory)

    const archiveName = `${packageManifest.name.replace(/^@/, '').replace('/', '-')}-${packageManifest.version}.tgz`
    const archivePath = join(destination, archiveName)
    if (!existsSync(archivePath)) {
      throw new Error(`${relativeDirectory}: pnpm pack did not create ${archiveName}`)
    }
    verifyTarball(archivePath, relativeDirectory, legalContents)
  } finally {
    for (const stagedPath of stagedPaths) rmSync(stagedPath, { force: true })
  }
}
