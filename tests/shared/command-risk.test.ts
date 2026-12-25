import { describe, expect, it } from 'vitest'
import { commandRisk, requestRisk, riskLine } from '../../src/shared/command-risk'
import { t } from '../../src/renderer/src/strings/t'

const WORKTREE = '/repos/shop/.worktrees/checkout'

function level(command: string): string {
  return commandRisk(command, WORKTREE).level
}

describe('commands that change nothing', () => {
  it.each([
    'npm test',
    'npm run test -- tests/renderer/higgsfield.test.ts',
    'npx vitest run tests/a.test.ts',
    `cd ${WORKTREE} && npm test 2>&1 | tail -20`,
    'CI=1 pytest -q',
    'go test ./...',
    'npx playwright test --project=development e2e/board.spec.ts'
  ])('%s runs the tests', (command) => {
    expect(commandRisk(command, WORKTREE)).toEqual({ level: 'safe', kind: 'tests' })
  })

  it.each(['npm run typecheck', 'npx tsc --noEmit', 'npx eslint src', 'npx prettier --check src'])(
    '%s checks the code',
    (command) => {
      expect(commandRisk(command, WORKTREE)).toEqual({ level: 'safe', kind: 'checks' })
    }
  )

  it.each(['git status', 'git log --oneline -5', 'git diff HEAD~1 -- src', 'git branch'])(
    '%s looks at the history',
    (command) => {
      expect(commandRisk(command, WORKTREE)).toEqual({ level: 'safe', kind: 'history' })
    }
  )

  it.each([
    'ls -la src',
    'cat package.json',
    'grep -rn "/api/" src',
    'rg useMoly src | head -5',
    `cat ${WORKTREE}/README.md`,
    'find . -name "*.ts"',
    'echo done',
    "sed -n '1,20p' src/a.ts",
    "sed 's|http|https|g' src/a.ts",
    'sort notes.txt'
  ])('%s only reads', (command) => {
    expect(commandRisk(command, WORKTREE)).toEqual({ level: 'safe', kind: 'reads' })
  })
})

describe('commands that change this worktree', () => {
  it.each([
    'mkdir -p src/board',
    'npx prettier --write src',
    "sed -i '' 's/a/b/' src/x.ts",
    'git add -A && git commit -m "Board cards"',
    'echo hi > notes.txt',
    'npm run build',
    'npx eslint --fix src',
    'mv a.ts b.ts',
    "sed --in-place 's/a/b/' src/x.ts",
    "sed -Ei 's/a/b/' src/x.ts",
    'find . -fls out.txt',
    'sort -o notes.txt notes.txt',
    'npm run lint:fix',
    'git checkout main',
    'git restore --staged src/a.ts',
    'git stash'
  ])('%s', (command) => {
    expect(level(command)).toBe('local')
  })
})

describe('commands that reach outside this worktree', () => {
  it.each([
    ['rm -rf dist', ['deletes']],
    ['git clean -fdx', ['deletes']],
    ['find . -name "*.log" -delete', ['deletes']],
    ['git reset --hard origin/main', ['deletes']],
    ['git checkout -- .', ['deletes']],
    ['git checkout -f', ['deletes']],
    ['git restore .', ['deletes']],
    ['git stash drop', ['deletes']],
    ['git stash clear', ['deletes']],
    ['git branch -D main', ['deletes']],
    ['git tag -d v1.0.0', ['deletes']],
    ['git push --force origin feat/checkout', ['publishes']],
    ['npm publish', ['publishes']],
    ['gh pr create --fill', ['publishes']],
    ['curl -s https://example.com', ['network']],
    ['npm install', ['network']],
    ['git pull', ['network']],
    ['cat ~/.ssh/id_rsa', ['elsewhere']],
    ['echo x > /tmp/out.txt', ['elsewhere']],
    ['cd .. && ls', ['elsewhere']],
    ['ls ../../other', ['elsewhere']],
    ['sudo ls', ['elsewhere']],
    ['rm notes.txt && git push', ['deletes', 'publishes']]
  ])('%s', (command, reasons) => {
    expect(commandRisk(command, WORKTREE)).toEqual({ level: 'outside', reasons })
  })
})

describe('commands continued on the next line with a backslash', () => {
  it.each([
    ['cat \\\n~/.ssh/id_rsa', 'cat ~/.ssh/id_rsa'],
    ['cat ~/.s\\\nsh/id_rsa', 'cat ~/.ssh/id_rsa'],
    ['cat "\\\n/etc/hosts"', 'cat "/etc/hosts"'],
    ['echo x > \\\n/tmp/out.txt', 'echo x > /tmp/out.txt'],
    ['cd src && \\\n  rm -rf dist', 'cd src && rm -rf dist'],
    ['git \\\n  push origin main', 'git push origin main'],
    ['r\\\nm -rf dist', 'rm -rf dist'],
    ['git push origin main 2>\\\n&1', 'git push origin main 2>&1'],
    ['npm \\\n  test', 'npm test']
  ])('%j is judged as %j', (continued, oneLine) => {
    expect(level(oneLine)).not.toBe('unknown')
    expect(commandRisk(continued, WORKTREE)).toEqual(commandRisk(oneLine, WORKTREE))
  })

  it.each([
    'echo $\\\n\\\n(rm -rf dist)',
    'echo "$\\\n(rm -rf dist)"',
    'cat <\\\n(rm -rf dist)',
    'echo >\\\n(rm -rf dist)'
  ])('%j still hides what runs', (command) => {
    expect(level(command)).toBe('unknown')
  })

  it('a backslash and a newline in single quotes stay text', () => {
    expect(commandRisk("rm -rf dist; echo 'cost $\\\n('", WORKTREE)).toEqual({
      level: 'outside',
      reasons: ['deletes']
    })
  })

  it.each(['ls # list \\\nrm -rf dist', 'echo \\\\\nrm -rf dist'])(
    '%j ends its first command at the newline',
    (command) => {
      expect(commandRisk(command, WORKTREE)).toEqual({ level: 'outside', reasons: ['deletes'] })
    }
  )
})

describe('redirects', () => {
  it.each([
    ['</dev/null git push origin main', ['publishes']],
    ['git <&3 clean -fdx', ['deletes']],
    ['npm test 2>&1#; git clean -fdx', ['deletes']],
    ['grep < /etc/passwd root', ['elsewhere']]
  ])('%s hides neither the program nor the file', (command, reasons) => {
    expect(commandRisk(command, WORKTREE)).toEqual({ level: 'outside', reasons })
  })

  it.each([
    ['npm test >&2', 'safe'],
    ['npm test 2>&-', 'safe'],
    ['npm test >&out.txt', 'local'],
    ['npm test 2>&1>out.txt', 'local']
  ])('%s is %s: only a file is written to', (command, expected) => {
    expect(level(command)).toBe(expected)
  })
})

describe('commands Moly cannot read', () => {
  it.each([
    'python script.py',
    'make deploy',
    'npm run dev',
    'echo $(whoami)',
    'echo `date`',
    'bash -c "ls"',
    'ls | xargs cat',
    'cat <<EOF > notes.txt',
    'echo done >(rm -rf dist)',
    'echo done > >(rm -rf dist)',
    "echo 'unterminated",
    '',
    'npx some-unknown-tool',
    `awk 'BEGIN{system("rm -rf src")}'`,
    "sed 's/x/rm -rf src/e' f",
    "sed 's/x/y/w out.txt' f",
    "sed '1e date' f",
    'rg --pre=./x.sh secret',
    'npm run build-and-publish',
    'npm run prefix-deploy',
    'npm run test-and-deploy'
  ])('%j is unknown', (command) => {
    expect(level(command)).toBe('unknown')
  })

  it('an unknown part outweighs safe and local parts, but not a reach outside', () => {
    expect(level('npm test && python fix.py')).toBe('unknown')
    expect(level('python fix.py && git push')).toBe('outside')
  })
})

describe('requests without a command', () => {
  it('judges an edit by where its files are', () => {
    expect(requestRisk('edit', [`${WORKTREE}/src/a.ts`], WORKTREE, 'mac')).toEqual({
      level: 'local'
    })
    expect(requestRisk('edit', ['/etc/hosts'], WORKTREE, 'mac')).toEqual({
      level: 'outside',
      reasons: ['elsewhere']
    })
    expect(requestRisk('edit', [], WORKTREE, 'mac')).toEqual({ level: 'unknown' })
  })

  it.each([
    ['C:\\Users\\Ada\\shop\\src\\a.ts', { level: 'local' }],
    ['c:/users/ada/shop/src/a.ts', { level: 'local' }],
    ['/c/Users/Ada/shop/src/a.ts', { level: 'local' }],
    ['src\\a.ts', { level: 'local' }],
    ['~\\.ssh\\config', { level: 'outside', reasons: ['elsewhere'] }],
    ['C:\\Users\\Ada\\.ssh\\config', { level: 'outside', reasons: ['elsewhere'] }],
    ['C:\\Users\\Ada\\shop\\..\\other\\a.ts', { level: 'outside', reasons: ['elsewhere'] }],
    ['D:\\Users\\Ada\\shop\\a.ts', { level: 'outside', reasons: ['elsewhere'] }]
  ])('judges an edit of %s on Windows by where the file is', (path, risk) => {
    expect(requestRisk('edit', [path], 'C:\\Users\\Ada\\shop', 'windows')).toEqual(risk)
  })

  it('reads, deletes, fetches and anything else', () => {
    expect(requestRisk('read', [`${WORKTREE}/a.ts`], WORKTREE, 'mac')).toEqual({
      level: 'safe',
      kind: 'reads'
    })
    expect(requestRisk('delete', [`${WORKTREE}/a.ts`], WORKTREE, 'mac')).toEqual({
      level: 'outside',
      reasons: ['deletes']
    })
    expect(requestRisk('fetch', [], WORKTREE, 'mac')).toEqual({
      level: 'outside',
      reasons: ['network']
    })
    expect(requestRisk('other', [], WORKTREE, 'mac')).toEqual({ level: 'unknown' })
    expect(requestRisk(null, [], WORKTREE, 'mac')).toEqual({ level: 'unknown' })
  })
})

it('says each level in plain words', () => {
  expect(riskLine({ level: 'safe', kind: 'tests' }, 'Ada')).toBe(t('risk.safe.tests'))
  expect(riskLine({ level: 'local' }, 'Ada')).toBe(t('risk.local'))
  expect(riskLine({ level: 'outside', reasons: ['deletes', 'network', 'publishes'] }, 'Ada')).toBe(
    'Reaches outside this worktree: deletes files, uses the network, and publishes code'
  )
  expect(riskLine({ level: 'unknown' }, 'Ada')).toBe(
    "Moly can't tell what this does. Open chat and ask Ada to explain."
  )
})
