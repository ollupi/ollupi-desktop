import type { OllupiClient } from '@ollupi/client'
import { afterEach, expect, it, vi } from 'vitest'
import { setBackend, setClient, useConnection } from '../gateway/connection'
import { gatewaySocket } from '../gateway/http'
import { attachTerminal } from './terminal'

vi.mock('../gateway/http', () => ({ gatewayPath: () => '/terminal', gatewaySocket: vi.fn() }))

function select(scope: string) {
  setBackend({ status: 'ready', url: 'ws://localhost/', token: 'test.' + scope, profile: scope, cacheScope: scope })
}
function setup() {
  vi.useFakeTimers()
  select('one')
  const call = vi.fn(async () => ({ terminalId: 'shell' }))
  setClient({ call } as unknown as OllupiClient)
  useConnection.setState({ gateway: 'connected' })
  const ws = { close: vi.fn() } as unknown as WebSocket
  vi.mocked(gatewaySocket).mockResolvedValue(ws)
  const output = { size: () => ({ cols: 80, rows: 24 }), write: vi.fn(), reset: vi.fn(), exited: vi.fn() }
  const stream = attachTerminal('w', 'env', output)
  return { stream, ws, call, output }
}

afterEach(() => {
  setBackend({ status: 'unset' })
  setClient(undefined)
  vi.useRealTimers()
  vi.clearAllMocks()
})

it('reattaches after a lost stream and a gateway reconnect, without restarting the shell', async () => {
  const { stream, ws, call } = setup()
  await vi.advanceTimersByTimeAsync(0)
  expect(call).toHaveBeenCalledWith('terminal/open', { workspaceId: 'w', environmentId: 'env', cols: 80, rows: 24 })
  useConnection.setState({ gateway: 'reconnecting' })
  ws.onclose!({ code: 1006 } as CloseEvent)
  await vi.advanceTimersByTimeAsync(1000)
  expect(call).toHaveBeenCalledTimes(1)
  useConnection.setState({ gateway: 'connected' })
  await vi.advanceTimersByTimeAsync(0)
  stream.dispose()
  expect(call).toHaveBeenCalledTimes(2)
  expect(ws.close).toHaveBeenCalledOnce()
})

it('retires the stream and ignores late events when the identity changes', async () => {
  const { stream, ws, call, output } = setup()
  await vi.advanceTimersByTimeAsync(0)
  select('two')
  ws.onmessage!({ data: 'previous' } as MessageEvent)
  ws.onclose!({ code: 1006 } as CloseEvent)
  await vi.advanceTimersByTimeAsync(6000)
  expect(output.write).not.toHaveBeenCalled()
  expect(await stream.close()).toBe(false)
  expect(ws.close).toHaveBeenCalledOnce()
  expect(call).toHaveBeenCalledTimes(1)
})
