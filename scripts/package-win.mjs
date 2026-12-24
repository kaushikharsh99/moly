// @ts-check
import { copyFile, open, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, join, relative, sep } from 'node:path'
import { FuseV1Options, getCurrentFuseWire } from '@electron/fuses'
import { build, Platform } from 'electron-builder'
import { checkBundledDependencies } from './bundle-dependencies.mjs'
import {
  APP_ROOT,
  EXECUTABLE,
  UNPACKED_DIR,
  bundleProblems,
  checksumLine,
  fileSha256,
  fuseState,
  isMachO
} from './windows-bundle.mjs'
import { esignerConfig, esignerSetup, socketSigningConfig } from './windows-sign.mjs'

const CHECKSUMS = join('dist', 'SHA256SUMS')
const BUILD_IDENTITY = join('dist', 'build.json')

const signingConfig = await step('check the signing setup', async () => {
  const args = process.argv.slice(2)
  const useDirect = args.includes('--sign')
  const socketIndex = args.indexOf('--sign-socket')
  const useSocket = socketIndex !== -1
  if (useDirect && useSocket) throw new Error('use either --sign or --sign-socket, not both.')
  if (useSocket) {
    const socketPath = args[socketIndex + 1]
    if (!socketPath || socketPath.trim() === '')
      throw new Error('--sign-socket requires a socket path.')
    return socketSigningConfig(socketPath)
  }
  if (useDirect) return esignerConfig(esignerSetup(process.env))
  return undefined
})

const installer = await step('package the Windows installer', async () => {
  // No arch or target here: both come from build.win in package.json, which the signing config
  // is merged into.
  const artifacts = await build({
    targets: Platform.WINDOWS.createTarget(),
    publish: 'never',
    config: signingConfig
  })
  const exe = artifacts.find((path) => path.endsWith('.exe'))
  if (!exe) throw new Error(`electron-builder made no .exe, only: ${artifacts.join(', ')}`)
  return exe
})

await step('check the unpacked app', async () => {
  const files = await listFiles(UNPACKED_DIR)
  const machOFiles = []
  for (const file of files.filter((path) => path.startsWith(`${APP_ROOT}/node_modules/`))) {
    if (isMachO(await readHead(join(UNPACKED_DIR, file)))) machOFiles.push(file)
  }
  const wire = await getCurrentFuseWire(join(UNPACKED_DIR, EXECUTABLE))
  const problems = bundleProblems(files, machOFiles, fuseState(wire[FuseV1Options.RunAsNode]))
  if (problems.length > 0) throw new Error(problems.map((problem) => `\n  ${problem}`).join(''))
})

await step('check the packed dependencies', () =>
  checkBundledDependencies(join(UNPACKED_DIR, APP_ROOT))
)

await step('write the checksum and build identity', async () => {
  await writeFile(CHECKSUMS, checksumLine(await fileSha256(installer), basename(installer)))
  await copyFile(join('out', 'main', 'build.json'), BUILD_IDENTITY)
  const megabytes = ((await stat(installer)).size / 1024 / 1024).toFixed(1)
  console.log(
    `\nInstaller: ${relative('.', installer)} (${megabytes} MB)\nChecksum:  ${CHECKSUMS}\nBuild:     ${BUILD_IDENTITY}`
  )
})

/**
 * @template T
 * @param {string} name
 * @param {() => Promise<T>} run
 * @returns {Promise<T>}
 */
async function step(name, run) {
  try {
    return await run()
  } catch (error) {
    console.error(
      `package:win failed to ${name}: ${error instanceof Error ? error.message : error}`
    )
    process.exit(1)
  }
}

/** @param {string} root */
async function listFiles(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
}

/** @param {string} file */
async function readHead(file) {
  const handle = await open(file, 'r')
  try {
    const head = new Uint8Array(4)
    const { bytesRead } = await handle.read(head, 0, 4, 0)
    return head.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}
