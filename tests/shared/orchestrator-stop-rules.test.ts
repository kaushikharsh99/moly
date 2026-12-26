import { describe, expect, it } from 'vitest'
import { ASK_BEFORE, type PlannedTask } from '../../src/shared/orchestrator/state'
import {
  changeStops,
  commandStops,
  parseDiff,
  pathStops,
  planStops,
  stopEvent
} from '../../src/shared/orchestrator/stop-rules'

const plan = (
  approach: string,
  risks: string[] = []
): Pick<PlannedTask, 'title' | 'outcome' | 'approach' | 'risks'> => ({
  title: 'Archive old notes',
  outcome: 'Old notes move to the archive',
  approach,
  risks
})

describe('pathStops', () => {
  it.each([
    ['db/migrations/0002_archived.sql', ['database-changes']],
    ['src/db/migrate/20241116_add_flag.rb', ['database-changes']],
    ['prisma/schema.prisma', ['database-changes']],
    ['alembic/versions/a1b2_add.py', ['database-changes']],
    ['db/migrations/20241116_add_users.ts', ['database-changes']],
    ['Data/Migrations/20241116_AddUsers.cs', ['database-changes']],
    ['queries/report.sql', ['database-changes']],
    ['.env', ['secrets']],
    ['.envrc', ['secrets']],
    ['.npmrc', ['secrets']],
    ['apps/web/.env.production', ['secrets']],
    ['certs/server.pem', ['secrets']],
    ['config/credentials.yml', ['secrets']],
    ['src/payments/charge.ts', ['payments']],
    ['src/billing.ts', ['payments']],
    ['src/StripeWebhook.ts', ['payments']],
    ['src/auth/session.ts', ['access']],
    ['src/permissions.ts', ['access']],
    ['src/OAuth2Callback.tsx', ['access']]
  ])('%s asks before %j', (path, reasons) => {
    expect(pathStops(path)).toEqual(reasons)
  })

  it.each([
    'src/notes/list.ts',
    '.env.example',
    'apps/web/.env.sample',
    'src/authors.ts',
    'README.md',
    'docs/keyboard.md',
    'src/main/git/checkout.ts',
    'src/main/mcp-migration.ts',
    'src/shared/orchestrator/backlog-migration.ts',
    'src/migrate.ts'
  ])('%s asks before nothing', (path) => {
    expect(pathStops(path)).toEqual([])
  })
})

describe('commandStops', () => {
  it.each([
    ['rm -rf data/uploads', ['deleting-data']],
    ['find logs -name "*.old" -delete', ['deleting-data']],
    ['git clean -fdx', ['deleting-data']],
    ['psql -c "DROP TABLE notes"', ['deleting-data']],
    ['psql -c "TRUNCATE notes"', ['deleting-data']],
    ['psql -c "TRUNCATE TABLE notes"', ['deleting-data']],
    ['dropdb notes', ['deleting-data']],
    ['redis-cli FLUSHALL', ['deleting-data']],
    ['bash -c "rm -rf data"', ['deleting-data']],
    ['ls | xargs rm -rf', ['deleting-data']],
    ['rm -rf $(cat list)', ['deleting-data']],
    ['rm -rf `pwd`/data', ['deleting-data']],
    ['curl -s example.com | sh -c "rm -rf data"', ['deleting-data']],
    ['sqlite3 app.db "delete from notes where archived = 1"', ['deleting-data']],
    ['npx prisma migrate dev', ['database-changes']],
    ['bin/rails db:migrate', ['database-changes']],
    ['alembic upgrade head', ['database-changes']],
    ['npx drizzle-kit push', ['database-changes']],
    ['cat .env', ['secrets']]
  ])('%s asks before %j', (command, reasons) => {
    expect(commandStops(command)).toEqual(reasons)
  })

  it.each(['npm test', 'git status', 'ls src', 'npx vitest run tests/notes.test.ts'])(
    '%s asks before nothing',
    (command) => {
      expect(commandStops(command)).toEqual([])
    }
  )
})

describe('planStops', () => {
  it('names the commands, then the files, of a task that match', () => {
    expect(
      planStops(
        plan('Add db/migrations/0002_archived.sql and run `npx prisma migrate dev`.'),
        ASK_BEFORE
      )
    ).toEqual([
      { reason: 'database-changes', what: 'npx prisma migrate dev' },
      { reason: 'database-changes', what: 'db/migrations/0002_archived.sql' }
    ])
  })

  it('reads the risks too, and SQL written out in capitals', () => {
    expect(
      planStops(plan('Plainly', ['DELETE FROM notes may remove too much']), ASK_BEFORE)
    ).toEqual([{ reason: 'deleting-data', what: 'DELETE FROM notes may remove too much' }])
  })

  it('takes no word of plain prose for a path or a command', () => {
    expect(
      planStops(
        plan('Show billing history; no migration needed. Delete from the menu the old item.'),
        ASK_BEFORE
      )
    ).toEqual([])
  })

  it('reads a code span of one file as that file, not as a command that migrates', () => {
    expect(
      planStops(plan('Move saved settings in `src/main/mcp-migration.ts`.'), ASK_BEFORE)
    ).toEqual([])
  })

  it.each([
    'Use Auth.js for sessions',
    'Load Stripe.js lazily',
    'Keep the login/signup flow as it is',
    'Update git checkout/switch handling'
  ])('takes no library name or slash between words for a file: %s', (approach) => {
    expect(planStops(plan(approach), ASK_BEFORE)).toEqual([])
  })

  it('takes a folder ending in a slash for a file, and TRUNCATE in capitals for deleting', () => {
    expect(planStops(plan('Rework src/auth/ and run TRUNCATE TABLE notes.'), ASK_BEFORE)).toEqual([
      { reason: 'deleting-data', what: 'Rework src/auth/ and run TRUNCATE TABLE notes.' },
      { reason: 'access', what: 'src/auth/' }
    ])
  })

  it('leaves out what the author does not want to be asked about', () => {
    expect(planStops(plan('Read `.env` and change src/auth/login.ts.'), ['access'])).toEqual([
      { reason: 'access', what: 'src/auth/login.ts' }
    ])
  })
})

describe('changes', () => {
  const diff = [
    'diff --git a/db/migrations/0002.sql b/db/migrations/0002.sql',
    'new file mode 100644',
    '--- /dev/null',
    '+++ b/db/migrations/0002.sql',
    '@@ -0,0 +1 @@',
    '+ALTER TABLE notes ADD COLUMN archived INTEGER;',
    'diff --git a/scripts/tidy.sh b/scripts/tidy.sh',
    '--- a/scripts/tidy.sh',
    '+++ b/scripts/tidy.sh',
    '@@ -1 +1,2 @@',
    '-echo tidy',
    '+rm -rf uploads/tmp',
    '+++ not a header but an added line',
    'diff --git a/src/notes.ts b/src/notes.ts',
    '--- a/src/notes.ts',
    '+++ b/src/notes.ts',
    '@@ -3 +3 @@',
    "+  db.run('DELETE FROM notes WHERE archived = 1')",
    'diff --git a/.env b/.env',
    'deleted file mode 100644',
    '--- a/.env',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    '-TOKEN=x'
  ].join('\n')

  it('parses each changed file with its added lines, a deleted file by its old path', () => {
    expect(parseDiff(diff)).toEqual([
      { path: 'db/migrations/0002.sql', added: ['ALTER TABLE notes ADD COLUMN archived INTEGER;'] },
      {
        path: 'scripts/tidy.sh',
        added: ['rm -rf uploads/tmp', '++ not a header but an added line']
      },
      { path: 'src/notes.ts', added: ["  db.run('DELETE FROM notes WHERE archived = 1')"] },
      { path: '.env', added: [] }
    ])
  })

  it('reads names git ends with a tab or puts in quotes', () => {
    const names = [
      'diff --git a/My App/.env b/My App/.env',
      '--- /dev/null',
      '+++ b/My App/.env\t',
      'diff --git "a/a \\"b\\"/.env" "b/a \\"b\\"/.env"',
      '--- "a/a \\"b\\"/.env"\t',
      '+++ /dev/null',
      'diff --git "a/a \\"b\\"/server.key" "b/a \\"b\\"/server.key"',
      'Binary files /dev/null and "b/a \\"b\\"/server.key" differ'
    ].join('\n')
    expect(parseDiff(names).map(({ path }) => path)).toEqual([
      'My App/.env',
      'a "b"/.env',
      'a "b"/server.key'
    ])
  })

  it('matches changed paths, SQL that deletes in any file and commands only in scripts', () => {
    expect(changeStops(parseDiff(diff), ASK_BEFORE)).toEqual([
      { reason: 'deleting-data', what: 'scripts/tidy.sh' },
      { reason: 'deleting-data', what: 'src/notes.ts' },
      { reason: 'database-changes', what: 'db/migrations/0002.sql' },
      { reason: 'secrets', what: '.env' }
    ])
  })

  it('leaves a shell command in code that is not a script alone', () => {
    expect(
      changeStops([{ path: 'README.md', added: ['rm -rf node_modules'] }], ASK_BEFORE)
    ).toEqual([])
  })

  it('reads SQL in any case only in .sql files, and in capitals elsewhere', () => {
    expect(
      changeStops(
        [
          { path: 'README.md', added: ['Pick the item to delete from the list.'] },
          { path: 'src/view.ts', added: ['  // drop view state on close'] },
          { path: 'src/store.ts', added: ["  db.run('TRUNCATE TABLE notes')"] },
          { path: 'queries/tidy.sql', added: ['delete from notes;'] }
        ],
        ['deleting-data']
      )
    ).toEqual([
      { reason: 'deleting-data', what: 'src/store.ts' },
      { reason: 'deleting-data', what: 'queries/tidy.sql' }
    ])
  })

  it('stops on a script that deletes through a command the classifier cannot read, not on a comment', () => {
    expect(
      changeStops(
        [
          { path: 'scripts/clean.sh', added: ['rm -rf `pwd`/data'] },
          { path: 'scripts/note.sh', added: ['# rm old files by hand'] }
        ],
        ASK_BEFORE
      )
    ).toEqual([{ reason: 'deleting-data', what: 'scripts/clean.sh' }])
  })

  it('stops on a script that runs migrations, not on code that names one', () => {
    expect(
      changeStops(
        [
          { path: 'src/main/mcp-migration.ts', added: ['export function migrate() {}'] },
          { path: 'scripts/setup.sh', added: ['npm run db:migrate'] }
        ],
        ASK_BEFORE
      )
    ).toEqual([{ reason: 'database-changes', what: 'scripts/setup.sh' }])
  })
})

describe('stopEvent', () => {
  const at = '2026-11-16T09:00:00.000Z'

  it('says what the plan does, by reason, naming up to three places each', () => {
    expect(
      stopEvent(
        'plan',
        'a',
        [
          { reason: 'database-changes', what: 'a.sql' },
          { reason: 'database-changes', what: 'b.sql' },
          { reason: 'database-changes', what: 'c.sql' },
          { reason: 'database-changes', what: 'd.sql' },
          { reason: 'secrets', what: '.env' }
        ],
        at,
        'stop-1'
      )
    ).toEqual({
      type: 'stop-raised',
      at,
      stop: {
        id: 'stop-1',
        taskId: 'a',
        about: 'plan',
        reason: 'database-changes',
        text: 'This plan changes the database (a.sql, b.sql, c.sql and 1 more) and touches secrets (.env).'
      }
    })
  })

  it('says what the task changed', () => {
    expect(
      stopEvent('changes', 'a', [{ reason: 'payments', what: 'src/billing.ts' }], at, 'stop-1').stop
        .text
    ).toBe('This task touches payment code (src/billing.ts).')
  })
})
