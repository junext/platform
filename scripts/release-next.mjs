import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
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
const stagedPaths = []

function run(command, args) {
  const pnpmExecPath = process.env.npm_execpath
  const isJavaScriptEntry = pnpmExecPath && /\.(?:cjs|mjs|js)$/.test(pnpmExecPath)
  const executable = isJavaScriptEntry ? process.execPath : (pnpmExecPath ?? 'pnpm')
  const executableArgs = isJavaScriptEntry ? [pnpmExecPath, ...args] : args
  const result = spawnSync(executable, executableArgs, {
    cwd: root,
    stdio: 'inherit',
  })

  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} failed with exit code ${result.status ?? 'unknown'}`)
  }
}

try {
  run('changeset version --snapshot next', ['exec', 'changeset', 'version', '--snapshot', 'next'])
  run('build public workspace packages', [
    '--filter',
    './packages/**',
    '--filter',
    './adapters/**',
    '-r',
    'build',
  ])
  run('verify public package contents', ['release:pack:dry-run'])

  for (const legalFile of legalFiles) {
    if (!existsSync(join(root, legalFile))) {
      throw new Error(`Missing root legal file: ${join(root, legalFile)}`)
    }
  }

  for (const relativeDirectory of packageDirectories) {
    const packageDirectory = join(root, relativeDirectory)
    const packageManifest = JSON.parse(readFileSync(join(packageDirectory, 'package.json'), 'utf8'))
    if (packageManifest.private === true) {
      throw new Error(`${relativeDirectory}: refusing to publish a private package`)
    }

    for (const legalFile of legalFiles) {
      const stagedPath = join(packageDirectory, legalFile)
      if (existsSync(stagedPath)) {
        throw new Error(`${stagedPath} already exists; refusing to overwrite it`)
      }
      copyFileSync(join(root, legalFile), stagedPath)
      stagedPaths.push(stagedPath)
    }
  }

  run('changeset publish --tag next --no-git-tag', [
    'exec',
    'changeset',
    'publish',
    '--tag',
    'next',
    '--no-git-tag',
  ])
} finally {
  for (const stagedPath of stagedPaths) rmSync(stagedPath, { force: true })
}
