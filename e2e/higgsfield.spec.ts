import { test, expect, type Locator } from '@playwright/test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { FakeHiggsfield } from '../tests/fixtures/higgsfield-server'
import { sessionOf, taskOf } from '../tests/fixtures/session'
import { HiggsfieldConnections } from '../src/main/higgsfield/connection'
import { allowedHiggsfieldTool } from '../src/shared/higgsfield'
import { MolylabMcp } from '../src/main/comms/molylab-mcp'
import { LoopbackServer } from '../src/main/comms/loopback-server'
import { StateStore } from '../src/main/store'
import { setOwnedSecretStore } from '../src/main/secrets/owned'
import { t } from '../src/renderer/src/strings/t'
import { launch, close, openSpace, seedStartAccount } from './launch'

// The upstream calls and OAuth browser are fake; only the chat runs in the app.
test('a Higgsfield connection added once serves the spaces it is assigned to', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'moly-higgsfield-'))
  const stateFile = join(dir, 'state.json')
  const store = new StateStore(stateFile)
  const fake = new FakeHiggsfield()
  const secrets = new Map<string, string>()
  setOwnedSecretStore({
    read: async (service, account) => secrets.get(`${service}/${account}`) ?? null,
    write: async (service, account, value) => {
      secrets.set(`${service}/${account}`, value)
    },
    remove: async (service, account) => {
      secrets.delete(`${service}/${account}`)
    },
    refusal: () => null
  })
  const upstream = createServer((req, res) => {
    void (async () => {
      let body = ''
      for await (const chunk of req) body += chunk
      const path = req.url ?? ''
      const target = path.startsWith('/cdn/')
        ? `https://cdn.higgsfield.ai${path.slice('/cdn'.length)}`
        : `https://mcp.higgsfield.ai${path}`
      const response = await fake.handle(
        new Request(target, {
          method: req.method,
          headers: Object.fromEntries(
            Object.entries(req.headers).flatMap(([key, value]) =>
              typeof value === 'string' ? [[key, value]] : []
            )
          ),
          ...(body ? { body } : {})
        })
      )
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    })().catch(() => {
      res.writeHead(500).end()
    })
  })
  const loopback = new LoopbackServer()
  let connection: HiggsfieldConnections | undefined
  const client = new Client({ name: 'fixture-agent', version: '1' })
  const foreign = new Client({ name: 'foreign-fixture-agent', version: '1' })
  let now = 1_000_000
  try {
    upstream.listen(0, '127.0.0.1')
    await once(upstream, 'listening')
    const address = upstream.address()
    if (!address || typeof address === 'string') throw new Error('Missing fixture address')
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.origin === 'https://cdn.higgsfield.ai') return fake.fetch(input, init)
      if (url.origin !== 'https://mcp.higgsfield.ai') throw new Error('Unexpected fixture origin')
      return fetch(`http://127.0.0.1:${address.port}${url.pathname}${url.search}`, init)
    }
    connection = new HiggsfieldConnections({
      store,
      fetchImpl,
      now: () => now,
      openBrowser: async (url) => {
        const response = await fetchImpl(url, { redirect: 'manual' })
        const callback = response.headers.get('location')
        if (!callback) throw new Error('Missing fixture callback')
        expect(await (await fetch(callback)).text()).toBe(t('higgsfield.returnToApp'))
      }
    })
    const spaceId = store.get().spaces[0].id
    store.update((state) => {
      state.spaces.push({ ...structuredClone(state.spaces[0]), id: 'other' })
      state.projects = [spaceId, 'other'].map((id, i) => ({
        id: `p${i}`,
        spaceId: id,
        name: 'Fixture',
        slug: `p${i}`,
        repoPath: dir,
        secrets: [],
        overrides: {}
      }))
      state.tasks = [taskOf('t0', { projectId: 'p0' }), taskOf('t1', { projectId: 'p1' })]
      state.sessions = [
        sessionOf('agent', { taskId: 't0' }),
        sessionOf('foreign', { taskId: 't1' })
      ]
    })
    await loopback.start()
    const mcp = new MolylabMcp({
      server: loopback,
      store,
      sessions: { transcriptSnapshot: () => [] }
    })
    const higgsfield = connection
    mcp.registerRemoteTools({
      accepts: allowedHiggsfieldTool,
      list: (ctx) => higgsfield.list(ctx.spaceId),
      call: (ctx, name, input, signal) => higgsfield.call(ctx.spaceId, name, input, signal)
    })
    const credentials = mcp.issueToken('agent')
    const foreignCredentials = mcp.issueToken('foreign')
    await client.connect(
      new StreamableHTTPClientTransport(new URL(credentials.url), {
        requestInit: { headers: { Authorization: `Bearer ${credentials.token}` } }
      })
    )
    await foreign.connect(
      new StreamableHTTPClientTransport(new URL(foreignCredentials.url), {
        requestInit: { headers: { Authorization: `Bearer ${foreignCredentials.token}` } }
      })
    )
    const sees = async (agent: Client): Promise<boolean> =>
      (await agent.listTools()).tools.some(({ name }) => name === 'generate_image')
    const assign = (id: string, higgsfieldAccountId: string | null): void => {
      store.update((state) => {
        const space = state.spaces.find((space) => space.id === id)
        if (space) space.identity.higgsfieldAccountId = higgsfieldAccountId
      })
    }
    expect(await sees(client)).toBe(false)
    await connection.add()
    const [account] = store.get().higgsfieldAccounts
    expect(account).toMatchObject({ label: 'Higgsfield', signedOut: false })
    expect(connection.status(account.id)).toBe('connected')
    expect(await sees(client)).toBe(false)

    assign(spaceId, account.id)
    expect(await sees(client)).toBe(true)
    expect(await sees(foreign)).toBe(false)
    const first = await client.callTool({
      name: 'generate_image',
      arguments: { prompt: 'A blue bird' }
    })
    expect(first).toMatchObject({ structuredContent: { id: 'image-1' } })

    const finished = await client.callTool({ name: 'jobs_wait', arguments: {} })
    expect(finished).toMatchObject({
      content: [{ type: 'text' }, { type: 'image', mimeType: 'image/png' }]
    })
    const refusal = await client.callTool({
      name: 'generate_image',
      arguments: { prompt: 'PLAN_REFUSAL' }
    })
    expect(refusal).toMatchObject({
      isError: true,
      content: [
        { type: 'text', text: 'Error starting generation: Requires basic plan or higher.' },
        { type: 'text', text: t('higgsfield.modelUnavailable') }
      ]
    })
    const launched = await launch(async (dir) => {
      await seedStartAccount(dir)
      return { FAKE_AGENT_HIGGSFIELD_RESULTS: JSON.stringify({ finished, refusal }) }
    })
    try {
      const { app, page } = launched
      // The app downloads results from the fake CDN behind the fixture server, never the network.
      await app.evaluate((_electron, port) => {
        const original = globalThis.fetch
        globalThis.fetch = (input, init) => {
          const url = new URL(input instanceof Request ? input.url : String(input))
          return url.origin === 'https://cdn.higgsfield.ai'
            ? original(`http://127.0.0.1:${port}/cdn${url.pathname}`, init)
            : original(input, init)
        }
      }, address.port)
      const sessionId = await page.evaluate(async () => {
        const picked = await window.moly.pickRepo()
        if (!picked) throw new Error('Missing fixture repository')
        const state = await window.moly.getState()
        const project = await window.moly.addProject({
          repoPath: picked.repoPath,
          spaceId: state.spaces[0].id
        })
        const { session } = await window.moly.createTask({
          projectId: project.id,
          title: 'Higgsfield results',
          agent: 'claude'
        })
        return session.id
      })
      await openSpace(page, 'Default')
      await page.evaluate((id) => window.moly.sendPrompt(id, 'HIGGSFIELD_RESULTS'), sessionId)
      const transcript = page.getByRole('region', { name: t('chat.transcript') })
      const refused = transcript.getByRole('button', {
        name: 'generate_image · Error starting generation: Requires basic plan or higher.'
      })
      await expect(refused).toHaveAttribute('aria-expanded', 'false')
      await refused.click()
      await expect(
        transcript.getByText(t('higgsfield.modelUnavailable'), { exact: false })
      ).toBeVisible()
      const image = transcript.locator('img[src^="moly-media://"]')
      await expect(image).toBeVisible()
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(2)
      await image.click()
      const imageDialog = page.getByRole('dialog', { name: t('chat.image') })
      await expect(imageDialog.locator('img')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(imageDialog).toBeHidden()

      const plays = (player: Locator): Promise<number> =>
        player.evaluate(async (element: HTMLMediaElement) => {
          element.muted = true
          await element.play()
          await new Promise<void>((resolve) =>
            element.addEventListener('timeupdate', () => resolve(), { once: true })
          )
          return element.currentTime
        })
      const video = transcript.locator('video[src^="moly-media://"]')
      await expect(video).toHaveCount(1)
      await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBe(64)
      expect(await plays(video)).toBeGreaterThan(0)
      await transcript.getByRole('button', { name: t('chat.openVideo') }).click()
      const videoDialog = page.getByRole('dialog', { name: t('chat.video') })
      await expect(videoDialog.locator('video')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(videoDialog).toBeHidden()

      const audio = transcript.locator('audio[src^="moly-media://"]')
      await expect(audio).toBeVisible()
      expect(await plays(audio)).toBeGreaterThan(0)

      const missing = 'https://cdn.higgsfield.ai/missing.mp4'
      await expect(
        transcript.getByText(t('chat.media.failed', { kind: t('chat.media.kind.video') }))
      ).toBeVisible()
      await expect(transcript.getByRole('link', { name: missing })).toHaveAttribute('href', missing)
      await expect(transcript.getByRole('button', { name: /^1 step(?: ·|$)/ })).toBeVisible()
    } finally {
      await close(launched)
    }

    assign('other', account.id)
    expect(await sees(foreign)).toBe(true)
    now += 121_000
    const shared = await Promise.all(
      [client, foreign].map((agent, i) =>
        agent.callTool({ name: 'generate_image', arguments: { prompt: `Bird ${i}` } })
      )
    )
    expect(shared.map((result) => result.isError ?? false)).toEqual([false, false])
    expect(fake.refreshes).toBe(1)
    fake.revokeAccessToken()
    expect(
      await client.callTool({ name: 'generate_image', arguments: { prompt: 'A green bird' } })
    ).toMatchObject({ structuredContent: { id: 'image-4' } })
    expect(fake.refreshes).toBe(2)

    fake.revokeAccessToken()
    fake.revokeRefreshToken()
    expect(
      await client.callTool({ name: 'generate_image', arguments: { prompt: 'A yellow bird' } })
    ).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: t('higgsfield.signedOutError') }]
    })
    expect(connection.status(account.id)).toBe('signedOut')
    expect(await sees(foreign)).toBe(false)
    await store.flush()
    const saved = JSON.parse(await readFile(stateFile, 'utf8'))
    expect(saved.higgsfieldAccounts[0].signedOut).toBe(true)
    expect(secrets.size).toBe(4)
    expect(
      [...secrets.keys()].every((key) => key.startsWith(`molylab:higgsfield:${account.id}/`))
    ).toBe(true)
    expect(
      /fixture-access|fixture-refresh|fixture-code|fixture-client/.test(
        await readFile(stateFile, 'utf8')
      )
    ).toBe(false)

    await connection.signInAgain(account.id)
    expect(connection.status(account.id)).toBe('connected')
    expect(await sees(foreign)).toBe(true)

    await connection.remove(account.id)
    expect(await sees(client)).toBe(false)
    expect(await sees(foreign)).toBe(false)
    expect(secrets.size).toBe(0)
    expect(store.get().higgsfieldAccounts).toEqual([])
    expect(store.get().spaces.map(({ identity }) => identity.higgsfieldAccountId)).toEqual([
      null,
      null
    ])
  } finally {
    await client.close()
    await foreign.close()
    await connection?.dispose()
    await loopback.stop()
    upstream.closeAllConnections()
    await new Promise<void>((resolve) => upstream.close(() => resolve()))
    await fake.close()
    await store.flush()
    setOwnedSecretStore(null)
    await rm(dir, { recursive: true, force: true })
  }
})
