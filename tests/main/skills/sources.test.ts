import { mkdir, writeFile, readdir, readFile, realpath, symlink } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { afterEach, expect, it, vi } from 'vitest'
import {
  inspectSkillSource,
  addSkills,
  checkImportSelection,
  importedSource
} from '../../../src/main/skills/import-skills'
import {
  parseSkillGitUrl,
  resolveTreeRef,
  remoteVersion,
  withGitSkills,
  skillGitErrorKey,
  skillGitEnv,
  gitStderr
} from '../../../src/main/skills/sources/git'
import { t } from '../../../src/renderer/src/strings/t'
import type { SkillCandidate, SkillSource } from '../../../src/shared/types'
import { MAX_ADOPT_BYTES } from '../../../src/shared/numbers'
import { extractSkillZip } from '../../../src/main/skills/sources/zip'
import { placeSkill } from '../../../src/main/skills/placement'
import { readLibraryIndex } from '../../../src/main/skills/library-index'
import * as zipSource from '../../../src/main/skills/sources/zip'
import * as libraryIndex from '../../../src/main/skills/library-index'
import { tempRoot, skillMarkdown, writeSkill } from '../../fixtures/skills'
import { onMac, onWindows } from '../../fixtures/platform'

vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs/promises')>())
}))

const root = (): string => tempRoot('skill-import-test')
afterEach(() => {
  vi.restoreAllMocks()
})
async function skill(path: string, name: string): Promise<void> {
  await writeSkill(path, name, `Use ${name}`, '')
}
const MADE_ON_UNIX = 0x0314
const MADE_ON_WINDOWS = 0x0014
function zip(
  entries: { name: string; text?: string; mode?: number; size?: number }[],
  madeBy = MADE_ON_UNIX
): Buffer {
  const locals: Buffer[] = [],
    central: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name),
      data = Buffer.from(entry.text ?? ''),
      compressed = deflateRawSync(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc32(data), 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(entry.size ?? data.length, 22)
    local.writeUInt16LE(name.length, 26)
    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50)
    header.writeUInt16LE(madeBy, 4)
    header.writeUInt16LE(8, 10)
    header.writeUInt32LE(crc32(data), 16)
    header.writeUInt32LE(compressed.length, 20)
    header.writeUInt32LE(entry.size ?? data.length, 24)
    header.writeUInt16LE(name.length, 28)
    header.writeUInt32LE(((entry.mode ?? 0o100644) << 16) >>> 0, 38)
    header.writeUInt32LE(offset, 42)
    locals.push(local, name, compressed)
    central.push(header, name)
    offset += local.length + name.length + compressed.length
  }
  const directory = Buffer.concat(central),
    end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}
it('finds multiple skills, disables existing names and adds selected skills to both vendors', async () => {
  const path = root(),
    library = join(path, 'library'),
    source = join(path, 'source')
  await skill(join(source, 'a'), 'alpha')
  await skill(join(source, 'b'), 'beta')
  const input = { kind: 'folder' as const, location: source }
  const targets = [join(path, 'claude'), join(path, 'codex')]
  await addSkills(library, input, ['alpha'], targets, {})
  const found = await inspectSkillSource(library, input, {})
  expect(found.map((s) => [s.name, s.exists])).toEqual([
    ['alpha', true],
    ['beta', false]
  ])
  expect(await readFile(join(targets[1], 'alpha', 'SKILL.md'), 'utf8')).toContain('alpha')
  expect(Object.keys((await readLibraryIndex(library)).skills)).toEqual(['alpha'])
  await expect(addSkills(library, input, ['alpha'], [], {})).rejects.toThrow('already')
})
it('reports skipped escaping links and rolls back all new library entries on a target conflict', async () => {
  const path = root(),
    source = join(path, 'source'),
    library = join(path, 'library')
  await skill(source, 'alpha')
  await symlink('/outside', join(source, 'escape'))
  const input = { kind: 'folder' as const, location: source }
  const result = await addSkills(library, input, ['alpha'], [], {})
  expect(result.skipped.join()).toContain('escape')
  await skill(source, 'beta')
  await mkdir(join(path, 'target', 'beta'), { recursive: true })
  await expect(addSkills(library, input, ['beta'], [join(path, 'target')], {})).rejects.toThrow(
    source
  )
  expect(await readdir(library)).toEqual(expect.arrayContaining(['alpha', '.library.json']))
  expect(await readdir(library)).not.toContain('beta')
  expect(Object.keys((await readLibraryIndex(library)).skills)).toEqual(['alpha'])
})
it.each(['http://host/repo', 'file:///repo', '/local', '-evil', 'https://user:secret@host/repo'])(
  'refuses unsafe git source %s',
  (url) => {
    expect(() => parseSkillGitUrl(url)).toThrow()
  }
)
it('parses allowed transports and a tree link with a confined subpath', () => {
  expect(parseSkillGitUrl('https://host/org/repo/tree/main/skills/a/')).toEqual({
    url: 'https://host/org/repo',
    rest: 'main/skills/a'
  })
  expect(parseSkillGitUrl('https://host/org/tree')).toEqual({
    url: 'https://host/org/tree',
    rest: ''
  })
  expect(parseSkillGitUrl('https://host/group/repo/-/tree/main/path')).toEqual({
    url: 'https://host/group/repo',
    rest: 'main/path'
  })
  expect(parseSkillGitUrl('ssh://git@host/org/repo').url).toBe('ssh://git@host/org/repo')
  expect(parseSkillGitUrl('git@host:org/repo').url).toBe('git@host:org/repo')
  expect(() => parseSkillGitUrl('https://host/org/repo/tree/main/%2e%2e/escape')).toThrow()
})
it('clones shallow through the supplied environment, restricts the search and always removes temp data', async () => {
  let temporary = ''
  const run = vi.fn(
    async (_args: string[], options: { cwd: string; env: NodeJS.ProcessEnv; timeout: number }) => {
      temporary = options.cwd
      if (_args.includes('ls-remote')) return 'abc123\trefs/heads/main\n'
      if (_args.includes('clone')) {
        await skill(join(temporary, 'repo', 'skills', 'a'), 'alpha')
        await skill(join(temporary, 'repo', 'other'), 'outside')
      }
      return 'abc123\n'
    }
  )
  await expect(
    withGitSkills(
      'https://host/org/repo/tree/main/skills',
      { PATH: '/moly', GIT_CONFIG_COUNT: '1' },
      async (folder, source) => {
        expect(source.commit).toBe('abc123')
        expect(folder).toBe(await realpath(join(temporary, 'repo', 'skills')))
        throw new Error('probe failure')
      },
      run
    )
  ).rejects.toThrow('probe failure')
  expect(run.mock.calls[0][0]).toEqual([
    'ls-remote',
    '--heads',
    '--tags',
    '--refs',
    '--',
    'https://host/org/repo',
    'main',
    'main/skills'
  ])
  expect(run.mock.calls[1][0]).toEqual(expect.arrayContaining(['--depth', '1', '--branch', 'main']))
  expect(run.mock.calls[0][1]).toMatchObject({
    timeout: 60000,
    env: {
      PATH: '/moly',
      GIT_TERMINAL_PROMPT: '0',
      GIT_ASKPASS: onMac ? '/usr/bin/false' : expect.any(String)
    }
  })
  await expect(readdir(temporary)).rejects.toMatchObject({ code: 'ENOENT' })
})
it('removes the temporary clone on timeout and names the source without printing subprocess output', async () => {
  let temp = ''
  const run = vi.fn(async (_args: string[], options: { cwd: string }) => {
    temp = options.cwd
    throw Object.assign(new Error('secret output'), { killed: true })
  })
  await expect(withGitSkills('https://host/org/repo', {}, async () => {}, run)).rejects.toThrow(
    '60'
  )
  await expect(readdir(temp)).rejects.toMatchObject({ code: 'ENOENT' })
})
it.each(['zip', 'skill'])('extracts a .%s and imports its skill', async (extension) => {
  const path = root(),
    file = join(path, `source.${extension}`)
  await writeFile(file, zip([{ name: 'alpha/SKILL.md', text: skillMarkdown('alpha', 'Review') }]))
  const input = { kind: 'zip' as const, location: file }
  expect((await inspectSkillSource(join(path, 'lib'), input, {}))[0].name).toBe('alpha')
  await addSkills(join(path, 'lib'), input, ['alpha'], [], {})
  expect((await readLibraryIndex(join(path, 'lib'))).skills.alpha.source).toEqual({
    kind: 'zip',
    file
  })
})
it.each([
  { name: '../escape' },
  { name: '/absolute' },
  { name: 'a/../../escape' },
  { name: 'C:\\escape' },
  { name: 'C:escape' },
  { name: 'link', mode: 0o120777 },
  { name: 'large', size: MAX_ADOPT_BYTES + 1 }
])('refuses archive entry $name', async (entry) => {
  const path = root(),
    file = join(path, 'bad.zip'),
    dest = join(path, 'extracted')
  await writeFile(file, zip([entry]))
  await mkdir(dest)
  await expect(extractSkillZip(file, dest)).rejects.toThrow()
})
it('imports nested files from an archive Windows PowerShell wrote with backslashes', async () => {
  const path = root(),
    file = join(path, 'pack.zip'),
    library = join(path, 'lib')
  const entries = [
    { name: 'pack\\alpha\\SKILL.md', text: skillMarkdown('alpha', 'Review'), mode: 0 },
    { name: 'pack\\alpha\\scripts\\run.sh', text: 'echo hi', mode: 0 },
    { name: 'pack\\alpha\\empty\\', mode: 0 }
  ]
  await writeFile(file, zip(entries, MADE_ON_WINDOWS))
  expect(await addSkills(library, { kind: 'zip', location: file }, ['alpha'], [], {})).toEqual({
    skipped: []
  })
  expect((await readdir(join(library, 'alpha'))).sort()).toEqual(['SKILL.md', 'empty', 'scripts'])
  expect(await readFile(join(library, 'alpha/scripts/run.sh'), 'utf8')).toBe('echo hi')
})
it.each([
  { name: '..\\escape', madeBy: MADE_ON_WINDOWS },
  { name: 'a\\..\\..\\escape', madeBy: MADE_ON_WINDOWS },
  { name: '\\absolute', madeBy: MADE_ON_WINDOWS },
  { name: '\\\\server\\share\\file', madeBy: MADE_ON_WINDOWS },
  { name: 'C:\\escape', madeBy: MADE_ON_WINDOWS },
  { name: 'a\\b', madeBy: MADE_ON_UNIX }
])('refuses the backslashes in archive entry $name', async ({ name, madeBy }) => {
  const path = root(),
    file = join(path, 'bad.zip'),
    dest = join(path, 'extracted')
  await writeFile(file, zip([{ name, mode: 0 }], madeBy))
  await mkdir(dest)
  await expect(extractSkillZip(file, dest)).rejects.toThrow('unsafe path')
  expect(await readdir(dest)).toEqual([])
})
it.runIf(onWindows).each(['a:b.txt', 'a.txt.', 'a.txt ', 'nul:/a'])(
  'refuses archive entry "%s", which Windows would store under another name',
  async (name) => {
    const path = root(),
      file = join(path, 'bad.zip'),
      dest = join(path, 'extracted')
    await writeFile(file, zip([{ name }]))
    await mkdir(dest)
    await expect(extractSkillZip(file, dest)).rejects.toThrow('unsafe path')
    expect(await readdir(dest)).toEqual([])
  }
)
it('reports missing and empty sources with the source path', async () => {
  const path = root()
  await expect(
    inspectSkillSource(join(path, 'lib'), { kind: 'folder', location: join(path, 'missing') }, {})
  ).rejects.toThrow('missing')
  await expect(
    inspectSkillSource(join(path, 'lib'), { kind: 'folder', location: path }, {})
  ).rejects.toThrow('SKILL.md')
})

it('rolls back earlier library copies and placements when the final index write fails', async () => {
  const path = root(),
    source = join(path, 'source'),
    library = join(path, 'library')
  await skill(join(source, 'a'), 'alpha')
  await skill(join(source, 'b'), 'beta')
  const target = join(path, 'target')
  vi.spyOn(libraryIndex, 'writeLibraryIndex').mockRejectedValueOnce(
    new Error('Index cannot be written')
  )
  await expect(
    addSkills(library, { kind: 'folder', location: source }, ['alpha', 'beta'], [target], {})
  ).rejects.toThrow(source)
  expect(await readdir(library)).toEqual([])
  expect((await readLibraryIndex(library)).skills).toEqual({})
  expect(await readdir(target)).toEqual([])
})

it('does not expose embedded credentials when a git source fails validation', async () => {
  const path = root()
  await expect(
    inspectSkillSource(
      join(path, 'lib'),
      { kind: 'git', location: 'https://user:private-password@host/repo' },
      {}
    )
  ).rejects.not.toThrow('private-password')
})

it('enforces the total size across archive entries and rejects corrupted contents', async () => {
  const path = root(),
    file = join(path, 'bad.zip'),
    dest = join(path, 'out')
  await mkdir(dest)
  await writeFile(
    file,
    zip([
      { name: 'a', size: 30 * 1024 * 1024 },
      { name: 'b', size: 30 * 1024 * 1024 }
    ])
  )
  await expect(extractSkillZip(file, dest)).rejects.toThrow('50 MB')
  const corrupt = zip([{ name: 'a', text: 'content' }])
  corrupt[31] ^= 0xff
  await writeFile(file, corrupt)
  await expect(extractSkillZip(file, dest)).rejects.toThrow()
})

it('removes archive extraction folders after both successful scans and invalid entries', async () => {
  const path = root(),
    file = join(path, 'source.zip')
  const extracted = vi.spyOn(zipSource, 'extractSkillZip')
  await writeFile(file, zip([{ name: 'SKILL.md', text: skillMarkdown('alpha', 'Review') }]))
  await inspectSkillSource(join(path, 'lib'), { kind: 'zip', location: file }, {})
  await writeFile(file, zip([{ name: '../escape' }]))
  await expect(
    inspectSkillSource(join(path, 'lib'), { kind: 'zip', location: file }, {})
  ).rejects.toThrow(file)
  const temps = extracted.mock.calls.map(([, destination]) => destination)
  expect(temps).toHaveLength(2)
  for (const temp of temps) await expect(readdir(temp)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('checks the selection before rejecting selected existing names', () => {
  const found: SkillCandidate[] = [
    { name: 'alpha', description: '', path: '.', exists: false },
    { name: 'beta', description: '', path: 'beta', exists: true }
  ]
  for (const names of [[], ['alpha', 'alpha'], ['missing'], ['beta', 'missing']])
    expect(() => checkImportSelection(names, found)).toThrow(t('skills.importSelection'))
  expect(() => checkImportSelection(['beta'], found)).toThrow(
    t('skills.importDuplicate', { name: 'beta' })
  )
  expect(() => checkImportSelection(['alpha'], found)).not.toThrow()
})

it('records each imported source relative to its discovery root', () => {
  expect(
    importedSource({ kind: 'folder', path: '/original' }, '/temporary', '/temporary/nested/skill')
  ).toEqual({ kind: 'folder', path: join('/original/nested/skill') })
  const git: SkillSource = {
    kind: 'git',
    url: 'https://host/repo',
    ref: 'main',
    subpath: 'skills',
    commit: 'abc'
  }
  expect(importedSource(git, '/repo/skills', '/repo/skills/nested')).toEqual({
    ...git,
    subpath: 'skills/nested'
  })
  expect(importedSource({ ...git, subpath: '' }, '/repo', '/repo')).toEqual({ ...git, subpath: '' })
  expect(importedSource(git, '/repo/skills', '/repo/skills')).toEqual(git)
  const archive: SkillSource = { kind: 'zip', file: '/source.zip' }
  expect(importedSource(archive, '/temporary', '/temporary/nested')).toEqual(archive)
})

it('imports a root skill without source control or dependency directories', async () => {
  const path = root()
  const source = join(path, 'source')
  const library = join(path, 'library')
  await skill(source, 'alpha')
  for (const name of ['.git', 'node_modules']) {
    await mkdir(join(source, name))
    await writeFile(join(source, name, 'ignored'), 'ignored')
  }
  expect(await addSkills(library, { kind: 'folder', location: source }, ['alpha'], [], {})).toEqual(
    { skipped: [] }
  )
  expect(await readdir(join(library, 'alpha'))).toEqual(['SKILL.md'])
})

it('removes the temporary clone after work resolves', async () => {
  let temporary = ''
  const run = vi.fn(async (args: string[], options: { cwd: string }) => {
    temporary = options.cwd
    if (args.includes('clone')) await skill(join(temporary, 'repo'), 'alpha')
    return 'abc123\n'
  })
  await expect(withGitSkills('https://host/org/repo', {}, async () => 'done', run)).resolves.toBe(
    'done'
  )
  await expect(readdir(temporary)).rejects.toMatchObject({ code: 'ENOENT' })
})

it.each([
  { error: { stderr: 'error output' }, expected: 'error output' },
  { error: { stderr: Buffer.from('buffer output') }, expected: 'buffer output' },
  ...[undefined, null, 'error', 1, {}, { stderr: 1 }].map((error) => ({ error, expected: '' }))
])('extracts git stderr from $error', ({ error, expected }) => {
  expect(gitStderr(error)).toBe(expected)
})

it.each([
  { stderr: Buffer.from('Host key verification failed: private-host'), key: 'skills.gitHostKey' },
  { stderr: 'Authentication failed: private-token', key: 'skills.gitAuth' },
  { stderr: 'Permission denied: private-key', key: 'skills.gitAuth' },
  { stderr: 'could not read Username: private-user', key: 'skills.gitAuth' },
  { stderr: 'terminal prompts disabled: private-user', key: 'skills.gitAuth' },
  { stderr: 'private-output', killed: true, key: 'skills.gitTimeout' },
  { stderr: 'private-output', key: 'skills.gitFailed' }
] as const)('maps git failures to $key without exposing stderr', ({ key, ...error }) => {
  expect(skillGitErrorKey(error)).toBe(key)
  const message = t(skillGitErrorKey(error))
  expect(message).not.toContain(error.stderr.toString())
  expect(message).not.toContain('private-')
})

it('offers an unindexed library folder again and preserves the leftover in trash', async () => {
  const path = root()
  const library = join(path, 'skills')
  const source = join(path, 'source')
  await skill(source, 'alpha')
  await skill(join(library, 'alpha'), 'interrupted')
  const input = { kind: 'folder' as const, location: source }
  expect(await inspectSkillSource(library, input, {})).toMatchObject([
    { name: 'alpha', exists: false }
  ])
  await addSkills(library, input, ['alpha'], [], {})
  expect(await readFile(join(library, 'alpha/SKILL.md'), 'utf8')).toContain('name: alpha')
  expect(Object.keys((await readLibraryIndex(library)).skills)).toEqual(['alpha'])
  const trash = join(path, '.molylab-trash')
  const slots = await readdir(trash)
  expect(slots).toHaveLength(1)
  expect(await readFile(join(trash, slots[0], 'alpha/SKILL.md'), 'utf8')).toContain('interrupted')
})

it('removes stale import directories on the next add without touching other folders or link targets', async () => {
  const path = root()
  const library = join(path, 'skills')
  const source = join(path, 'source')
  await skill(source, 'alpha')
  await skill(join(library, '.import-old/alpha'), 'partial')
  await skill(join(library, 'unindexed'), 'keep')
  await skill(join(path, 'outside'), 'outside')
  await symlink(join(path, 'outside'), join(library, '.import-link'))
  await addSkills(library, { kind: 'folder', location: source }, ['alpha'], [], {})
  expect(await readdir(library)).not.toContain('.import-old')
  expect(await readFile(join(library, 'unindexed/SKILL.md'), 'utf8')).toContain('keep')
  expect(await readFile(join(path, 'outside/SKILL.md'), 'utf8')).toContain('outside')
})

it.runIf(onMac).each(['fifo', 'device'])(
  'rejects a %s archive source before opening it',
  async (kind) => {
    const path = root()
    const file = kind === 'device' ? '/dev/null' : join(path, 'source.zip')
    if (kind === 'fifo') execFileSync('/usr/bin/mkfifo', [file])
    const opened = vi.spyOn(fs, 'open').mockRejectedValue(new Error('opened a non-regular source'))
    await expect(
      inspectSkillSource(join(path, 'lib'), { kind: 'zip', location: file }, {})
    ).rejects.toThrow(t('config.notFile', { path: file }))
    expect(opened).not.toHaveBeenCalled()
  }
)

it.each(['refs/heads/', 'refs/tags/'])(
  'resolves the longest remote %s prefix and trims the subpath',
  async (namespace) => {
    let temporary = ''
    const run = vi.fn(async (args: string[], options: { cwd: string }) => {
      temporary = options.cwd
      if (args.includes('ls-remote'))
        return [
          'abc\trefs/heads/feature',
          `abc\t${namespace}feature/x`,
          'abc\trefs/tags/feature/x/skills/y^{}'
        ].join('\n')
      if (args.includes('clone')) await skill(join(temporary, 'repo/skills/y'), 'alpha')
      return 'abc123\n'
    })
    await withGitSkills(
      'https://host/org/repo/tree/feature/x/skills/y/',
      { PATH: '/moly', GIT_CONFIG_COUNT: '1' },
      async (folder, source) => {
        expect(folder).toBe(await realpath(join(temporary, 'repo/skills/y')))
        expect(source).toMatchObject({ ref: 'feature/x', subpath: 'skills/y', commit: 'abc123' })
      },
      run
    )
    expect(run.mock.calls[0][0]).toEqual([
      'ls-remote',
      '--heads',
      '--tags',
      '--refs',
      '--',
      'https://host/org/repo',
      'feature',
      'feature/x',
      'feature/x/skills',
      'feature/x/skills/y'
    ])
    expect(run.mock.calls[0][1]).toMatchObject({
      timeout: 60000,
      env: { PATH: '/moly', GIT_CONFIG_COUNT: '1', GIT_TERMINAL_PROMPT: '0' }
    })
    expect(run.mock.calls[1][0]).toEqual(expect.arrayContaining(['--branch', 'feature/x']))
    await expect(readdir(temporary)).rejects.toMatchObject({ code: 'ENOENT' })
  }
)

it('names the whole tree remainder when no remote ref matches and does not clone', async () => {
  let temporary = ''
  const run = vi.fn(async (_args: string[], options: { cwd: string }) => {
    temporary = options.cwd
    return 'abc\trefs/heads/feature/xy\n'
  })
  await expect(
    withGitSkills('https://host/org/repo/tree/feature/x/skills/y/', {}, async () => {}, run)
  ).rejects.toThrow('feature/x/skills/y')
  expect(run).toHaveBeenCalledTimes(1)
  await expect(readdir(temporary)).rejects.toMatchObject({ code: 'ENOENT' })
})

it.runIf(onMac)('allows colons within archive entry names', async () => {
  const path = root()
  const file = join(path, 'source.zip')
  await writeFile(
    file,
    zip([
      { name: 'c/SKILL.md', text: skillMarkdown('alpha', 'Review') },
      { name: 'c/a:b.txt', text: 'ordinary content' }
    ])
  )
  await addSkills(join(path, 'lib'), { kind: 'zip', location: file }, ['alpha'], [], {})
  expect(await readFile(join(path, 'lib/alpha/a:b.txt'), 'utf8')).toBe('ordinary content')
})

it.each([
  'no front matter',
  '---\nname: [broken\n---',
  '---\ndescription: Review\n---',
  '---\nname: alpha\n---'
])('names the archive entry in metadata errors for %s', async (text) => {
  const path = root()
  const file = join(path, 'source.zip')
  await writeFile(file, zip([{ name: 'nested/skill.md', text }]))
  for (const work of [
    () => inspectSkillSource(join(path, 'lib'), { kind: 'zip', location: file }, {}),
    () => addSkills(join(path, 'lib'), { kind: 'zip', location: file }, ['alpha'], [], {})
  ]) {
    const result = await work().catch((error: unknown) => error)
    expect(result).toBeInstanceOf(Error)
    expect(String(result)).toContain(join(file, 'nested/skill.md'))
    expect(String(result)).not.toContain('moly-skill-zip-')
  }
})

it.each([
  {
    output: 'abc\trefs/heads/feature/x\n',
    rest: 'feature/x/skills',
    expected: { ref: 'feature/x', subpath: 'skills' }
  },
  {
    output: 'abc\trefs/heads/feature\nabc\trefs/tags/feature/x\n',
    rest: 'feature/x/skills',
    expected: { ref: 'feature/x', subpath: 'skills' }
  },
  {
    output: 'abc\trefs/heads/feature/xy\nabc\trefs/heads/other/feature/x\n',
    rest: 'feature/x/skills',
    expected: undefined
  },
  {
    output: 'abc\trefs/tags/feature/x\n',
    rest: 'feature/x/skills///',
    expected: { ref: 'feature/x', subpath: 'skills' }
  },
  {
    output: 'abc\trefs/heads/feature/x\n',
    rest: 'feature/x/',
    expected: { ref: 'feature/x', subpath: '' }
  }
])('resolves tree refs for $rest from $output', ({ output, rest, expected }) => {
  expect(resolveTreeRef(output, rest)).toEqual(expected)
})

it('re-adds an interrupted import with an unindexed library folder and current placement', async () => {
  const path = root()
  const library = join(path, 'library')
  const source = join(path, 'source')
  const target = join(path, 'target')
  await skill(source, 'alpha')
  await skill(join(library, 'alpha'), 'alpha')
  expect((await placeSkill(library, 'alpha', target)).state).toBe('current')
  expect((await readLibraryIndex(library)).skills).toEqual({})
  await expect(
    addSkills(library, { kind: 'folder', location: source }, ['alpha'], [target], {})
  ).resolves.toEqual({ skipped: [] })
  expect(Object.keys((await readLibraryIndex(library)).skills)).toEqual(['alpha'])
  expect(await readFile(join(target, 'alpha/SKILL.md'), 'utf8')).toContain('name: alpha')
})

it('prefers a branch, then a peeled tag, tag and HEAD', () => {
  const head = `${'a'.repeat(40)}\tHEAD`
  const tag = `${'b'.repeat(64)}\trefs/tags/main`
  const peeled = `${'c'.repeat(40)}\trefs/tags/main^{}`
  const branch = `${'d'.repeat(40)}\trefs/heads/main`
  expect(remoteVersion([head, tag, peeled, branch].join('\n'), 'main')).toBe('d'.repeat(40))
  expect(remoteVersion([head, tag, peeled].join('\n'), 'main')).toBe('c'.repeat(40))
  expect(remoteVersion([head, tag].join('\n'), 'main')).toBe('b'.repeat(64))
  expect(remoteVersion(head, '')).toBe('a'.repeat(40))
})
it.each([
  '',
  'abcd\tHEAD',
  `${'g'.repeat(40)}\tHEAD`,
  `${'a'.repeat(65)}\tHEAD`,
  `${'a'.repeat(40)}\trefs/heads/other`
])('rejects missing or malformed refs: %s', (output) => {
  expect(remoteVersion(output, 'main')).toBeNull()
})

it('git for skill sources never prompts: /usr/bin/false on macOS, the no-prompt script on Windows', () => {
  const mac = skillGitEnv({ PATH: '/bin' }, 'mac', '/unused')
  expect(mac).toMatchObject({ GIT_ASKPASS: '/usr/bin/false', SSH_ASKPASS: '/usr/bin/false' })
  const windows = skillGitEnv({}, 'windows', 'C:\\Users\\A\\molylab\\guards\\no-prompt')
  expect(windows).toMatchObject({
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: 'C:/Users/A/molylab/guards/no-prompt',
    SSH_ASKPASS: 'C:/Users/A/molylab/guards/no-prompt',
    GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes'
  })
})
