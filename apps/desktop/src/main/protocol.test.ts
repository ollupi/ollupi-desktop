import { expect, it, vi } from 'vitest'
import { rendererURL, serveRenderer } from './protocol'

const handle = vi.hoisted(() => vi.fn<(scheme: string, handler: (request: Request) => Promise<Response>) => void>())
vi.mock('electron', () => ({
  protocol: { handle },
  net: { fetch: async () => new Response('<html></html>') },
}))

it('allows workspace video blobs in the packaged renderer without widening the default policy', async () => {
  serveRenderer('/renderer', async () => ['wss://gateway.test', 'https://gateway.test'])
  const handler = handle.mock.calls[0]![1]
  const response = await handler(new Request(rendererURL))
  const directives = response.headers.get('Content-Security-Policy')?.split(/;\s*/)
  expect(directives).toContain("media-src 'self' blob:")
  expect(directives).toContain("default-src 'self'")
  expect(directives).toContain("script-src 'self'")
})
