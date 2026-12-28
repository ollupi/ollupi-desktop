import { gateway, identity, useConnection } from '../gateway/connection'
import { gatewayPath, gatewaySocket } from '../gateway/http'
import { run } from '../gateway/run'

const RETRY_MS = [500, 1000, 2000, 5000]
type Size = { cols: number; rows: number }
export type TerminalStatus = 'connecting' | 'connected' | 'reconnecting' | 'exited' | 'failed'

interface TerminalOutput {
  size(): Size
  reset(): void
  write(data: string | Uint8Array): void
  status(state: TerminalStatus): void
}

/** A panel owns a stream. Only an explicit restart closes the workspace shell. */
export function attachTerminal(workspaceId: string, environmentId: string, output: TerminalOutput) {
  const owner = identity()
  const encoder = new TextEncoder()
  let terminalId: string | undefined
  let socket: WebSocket | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let tries = 0
  let stopped = false
  let opening = false
  const live = () => !stopped && identity() === owner

  function reconnect() {
    if (!live()) return
    output.status('reconnecting')
    clearTimeout(retry)
    retry = setTimeout(attach, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)])
  }

  function attach() {
    if (!live() || socket || opening) return
    if (useConnection.getState().gateway !== 'connected') {
      output.status('reconnecting')
      return
    }
    clearTimeout(retry)
    output.status(tries ? 'reconnecting' : 'connecting')
    opening = true
    void run(e => e.terminal, async () => {
      const opened = await gateway().call('terminal/open', { workspaceId, environmentId, ...output.size() })
      if (!live()) return
      terminalId = opened.terminalId
      const ws = await gatewaySocket(gatewayPath('terminal', { terminal: terminalId }))
      if (!live()) return ws.close()
      socket = ws
      ws.binaryType = 'arraybuffer'
      ws.onopen = () => {
        if (!live() || socket !== ws) return ws.close()
        tries = 0
        output.reset()
        output.status('connected')
      }
      ws.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
        if (live() && socket === ws) output.write(typeof event.data === 'string' ? event.data : new Uint8Array(event.data))
      }
      ws.onclose = event => {
        if (!live() || socket !== ws) return
        socket = undefined
        if (event.code === 1000 && event.reason.startsWith('exit')) {
          stopped = true
          output.status('exited')
        } else reconnect()
      }
      return true
    }).then((attached) => {
      opening = false
      if (!attached && live()) {
        if (useConnection.getState().gateway !== 'connected') output.status('reconnecting')
        else output.status('failed')
      }
    })
  }

  const unsubscribe = useConnection.subscribe((now, before) => {
    if (now.identity !== owner) dispose()
    else if (now.gateway === 'connected' && before.gateway !== 'connected') attach()
  })
  function dispose() {
    stopped = true
    unsubscribe()
    clearTimeout(retry)
    socket?.close()
  }
  attach()

  return {
    dispose,
    send(text: string) {
      if (live() && socket?.readyState === WebSocket.OPEN) socket.send(encoder.encode(text))
    },
    resize(size: Size) {
      if (!live() || !terminalId || useConnection.getState().gateway !== 'connected') return
      void gateway().call('terminal/resize', { terminalId, ...size }).catch(() => {})
    },
    close: () => run(e => e.terminal, async () => {
      if (identity() !== owner) return false
      if (terminalId && !stopped) await gateway().call('terminal/close', { terminalId })
      dispose()
      return true
    }),
  }
}
