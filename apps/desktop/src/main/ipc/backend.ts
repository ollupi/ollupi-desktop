import { BrowserWindow, dialog, ipcMain } from 'electron'
import { IpcChannel, type BackendState, type ServerInput } from '../../shared/ipc'
import { broadcast } from '../window'
import type { Backend } from '../backend/backend'
import type { LocalCloudflareStore } from '../backend/cloudflare'
import type { ServerStore, ServerTarget } from '../backend/servers'
import { readSkillFolder } from '../backend/skills'
import type { LocalServer } from '../localServer'
import { text, argumentsOf } from './validation'

export function registerBackend(backend: Backend, servers: ServerStore, local: LocalServer, cloudflare: LocalCloudflareStore): void {
  ipcMain.handle(IpcChannel.BackendState, () => backend.state)
  ipcMain.handle(IpcChannel.BackendRestart, () => backend.restart())
  ipcMain.handle(IpcChannel.BackendCheck, () => backend.check())
  ipcMain.handle(IpcChannel.ServersRead, () => servers.read())
  // A new server, an edit, a switch or a removal that changes what the
  // window connects to reconnects and reloads the windows, whose CSP names
  // the one host they reach.
  ipcMain.handle(IpcChannel.ServersSave, async (_event, input: unknown) => {
    const before = await servers.target().catch(() => undefined)
    await servers.save(serverInput(input))
    await reconnect(servers, backend, before)
  })
  ipcMain.handle(IpcChannel.ServersSelect, async (_event, id: unknown) => {
    const before = await servers.target().catch(() => undefined)
    await servers.select(serverID(id))
    await reconnect(servers, backend, before)
  })
  ipcMain.handle(IpcChannel.ServersRemove, async (_event, id: unknown) => {
    const before = await servers.target().catch(() => undefined)
    const managed = await servers.managed()
    await servers.remove(serverID(id))
    // The server the app runs is stopped with it.
    if (managed?.id === id) await local.stop()
    await reconnect(servers, backend, before)
  })
  // The first run, and the button that starts it again: the app's own
  // server, kept as the one in use.
  ipcMain.handle(IpcChannel.LocalStart, async () => {
    const before = await servers.target().catch(() => undefined)
    await local.provide()
    await reconnect(servers, backend, before)
  })
  ipcMain.handle(IpcChannel.LocalCloudflare, async () => {
    if ((await servers.managed())?.active) return cloudflare.read()
  })
  ipcMain.handle(IpcChannel.LocalCloudflareSave, async (_event, input: unknown) => {
    if (!(await servers.managed())?.active) throw new Error('Cloudflare credentials must be configured on the active server.')
    const data = argumentsOf(input)
    cloudflare.save({ url: text(data.url), token: text(data.token), rootPath: text(data.rootPath) })
    await local.stop()
    await restartAndReload(backend)
  })
  ipcMain.handle(IpcChannel.LocalMacSandbox, () => local.macSandbox())
  ipcMain.handle(IpcChannel.LocalWorkspaceChooseFolder, async (event) => {
    if (!(await servers.managed())?.active) throw new Error('Choose a workspace folder on This Computer.')
    return (await pickDirectory(event.sender)) ?? null
  })
  ipcMain.handle(IpcChannel.LocalMacSandboxChooseRoot, async (event) =>
    (await pickDirectory(event.sender, local.macSandbox().rootPath)) ?? null)
  ipcMain.handle(IpcChannel.LocalMacSandboxSave, (_event, input: unknown) => {
    const data = argumentsOf(input)
    return local.saveMacSandbox({ url: text(data.url), token: data.token === undefined ? undefined : text(data.token), rootPath: text(data.rootPath) })
  })
  // The folder is read here and sent whole; the server reads it as a skill.
  ipcMain.handle(IpcChannel.SkillsImport, async (event) => {
    const source = await pickDirectory(event.sender)
    return source === undefined ? undefined : readSkillFolder(source)
  })
  // The profile the window acts as on the server in use: kept with the
  // server for the next start, and the next connection is named by it. The
  // server refuses a token for a profile it does not hold, or another
  // profile for a token that is not an operator's.
  ipcMain.handle(IpcChannel.ProfileSelect, async (_event, profile: unknown) => {
    await servers.selectProfile(text(profile))
    await backend.restart()
  })
  backend.on('state', (state: BackendState) => broadcast(IpcChannel.BackendChanged, state))
}

async function pickDirectory(sender: Electron.WebContents, defaultPath?: string): Promise<string | undefined> {
  const opts: Electron.OpenDialogOptions = { properties: ['openDirectory', 'createDirectory'], defaultPath }
  const win = BrowserWindow.fromWebContents(sender)
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  return res.canceled ? undefined : res.filePaths[0]
}

function serverInput(value: unknown): ServerInput {
  const v = value as Partial<ServerInput> | null
  const id = v?.id
  if (id !== undefined && typeof id !== 'string') throw new Error('expected a server')
  return { id, name: text(v?.name), url: text(v?.url), token: text(v?.token), accessClientId: text(v?.accessClientId), accessClientSecret: text(v?.accessClientSecret) }
}

function serverID(value: unknown): string {
  const id = text(value)
  if (!id) throw new Error('expected a server')
  return id
}

/** Reconnects and reloads the windows when what the window connects to
 * changed: another address, token or Access token, or none. */
async function reconnect(servers: ServerStore, backend: Backend, before: ServerTarget | undefined): Promise<void> {
  const after = await servers.target().catch(() => undefined)
  if (sameTarget(before, after)) return
  await restartAndReload(backend)
}

async function restartAndReload(backend: Backend): Promise<void> {
  await backend.restart()
  for (const win of BrowserWindow.getAllWindows()) win.webContents.reload()
}

function sameTarget(a: ServerTarget | undefined, b: ServerTarget | undefined): boolean {
  if (!a || !b) return a === b
  return a.url === b.url && a.token === b.token && a.access?.clientId === b.access?.clientId && a.access?.clientSecret === b.access?.clientSecret
}
