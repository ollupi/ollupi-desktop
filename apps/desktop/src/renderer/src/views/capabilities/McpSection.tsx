// One server can provide tools for several agents. Keep all names for edit validation.
import type { MCPServer } from '@ollupi/protocol'
import { Button, Details, Dialog, Field, IconButton, Input, Select, Textarea } from '@ollupi/ui'
import { CircleAlert, CircleCheck, Clock, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { nameError, removeServer, saveServer, type McpFields, type ToolCatalog } from '../../domains/mcp'
import { useT, type Messages } from '../../i18n'
import { AgentNames, forAgent, type Audience } from './AgentFilter'

export function McpSection({ servers, tools, agent, refresh }: ToolCatalog & { agent: Audience; refresh(): void }) {
  const m = useT()
  const shown = forAgent(servers, agent)
  const available = forAgent(tools, agent)
  const [editing, setEditing] = useState<{ name?: string }>()

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-title">{m.capabilities.serverCount(shown.length)}</h2>
        <Button variant="primary" icon={<Plus size={14} />} onClick={() => setEditing({})}>
          {m.settings.mcp.addServer}
        </Button>
        {servers.length > 0 && (
          <Button variant="ghost" icon={<RotateCw size={14} />} onClick={refresh}>
            {m.settings.mcp.refreshStatus}
          </Button>
        )}
      </div>
      {servers.length === 0 ? (
        <p className="text-ui text-fg-subtle">{m.settings.mcp.empty}</p>
      ) : shown.length === 0 ? (
        <p className="text-ui text-fg-muted">{m.capabilities.noMcp}</p>
      ) : (
        <ul className="management-card divide-y divide-line">
          {shown.map((s) => (
            <ServerCard
              key={s.name}
              server={s}
              tools={available.filter((t) => t.provider === s.name).map((t) => t.name)}
              onEdit={() => setEditing({ name: s.name })}
              onRemove={() => {
                if (confirm(m.settings.mcp.confirmRemove(s.name))) void removeServer(s.name)
              }}
            />
          ))}
        </ul>
      )}
      {editing && (
        <ServerDialog
          server={servers.find((s) => s.name === editing.name)}
          taken={servers.filter((s) => s.name !== editing.name).map((s) => s.name)}
          onClose={() => setEditing(undefined)}
          onSave={async (fields) => {
            if (await saveServer(fields, editing.name)) setEditing(undefined)
          }}
        />
      )}
    </>
  )
}

function ServerCard({ server: s, tools, onEdit, onRemove }: { server: MCPServer; tools: string[]; onEdit(): void; onRemove(): void }) {
  const m = useT()
  const c = m.settings.mcp.card
  const status = s.status
  const keys = Object.keys((s.url ? s.headers : s.env) ?? {})
  const StatusIcon = !status ? Clock : status.connected ? CircleCheck : CircleAlert
  return (
    <li className="flex flex-col gap-2 px-5 py-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-ui font-semibold wrap-anywhere text-fg">{s.name}</span>
            <span className={status && !status.connected ? 'inline-flex items-center gap-1 text-small text-danger' : 'inline-flex items-center gap-1 text-small text-fg-muted'}>
              <StatusIcon size={14} aria-hidden />
              {!status ? c.notStarted : status.connected ? c.connected(status.tools) : c.notConnected}
            </span>
          </div>
          <div className="flex items-center gap-3 text-small text-fg-subtle">
            <span>{s.url ? 'HTTP' : 'stdio'}</span>
            <AgentNames roles={s.roles} />
          </div>
        </div>
        <div className="flex">
          <IconButton label={c.edit(s.name)} size="sm" onClick={onEdit}><Pencil size={14} /></IconButton>
          <IconButton label={c.remove(s.name)} className="hover:text-danger focus-visible:text-danger" size="sm" onClick={onRemove}><Trash2 size={14} /></IconButton>
        </div>
      </div>
      {status?.error && <pre className="selectable max-h-40 overflow-auto font-mono text-small wrap-anywhere whitespace-pre-wrap text-danger">{status.error}</pre>}
      {!!status?.skippedTools?.length && (
        <p className="text-small wrap-anywhere text-fg-muted">{c.skipped(<span className="font-mono">{status.skippedTools.join(', ')}</span>)}</p>
      )}
      <Details summary={m.capabilities.serverDetails} className="text-small text-fg-muted">
        <div className="selectable mt-2 flex flex-col gap-2 rounded-lg bg-surface p-3 font-mono text-small wrap-anywhere text-fg-muted">
          <span>{s.url || [s.command, ...(s.args ?? [])].join(' ')}</span>
          {keys.length > 0 && <span>{s.url ? c.headers : c.env} · {keys.join(', ')}</span>}
          {tools.map((t) => <code key={t}>{t}</code>)}
        </div>
      </Details>
    </li>
  )
}

function toLines(values: Record<string, string | undefined> | undefined, sep: string): string {
  return Object.entries(values ?? {})
    .map(([k, v]) => `${k}${sep}${v ?? ''}`)
    .join('\n')
}

/** Parses KEY=value (or Name: value) lines. */
function fromLines(text: string, sep: string, m: Messages): { values: Record<string, string>; error?: string } {
  const values: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const at = line.indexOf(sep)
    const key = at > 0 ? line.slice(0, at).trim() : ''
    if (!key) return { values, error: m.settings.mcp.lineFormat(sep) }
    if (key in values) return { values, error: m.settings.mcp.listedTwice(key) }
    values[key] = line.slice(at + sep.length).trim()
  }
  return { values }
}

function ServerDialog({
  server,
  taken,
  onClose,
  onSave,
}: {
  server: MCPServer | undefined
  taken: string[]
  onClose(): void
  onSave(fields: McpFields): Promise<void>
}) {
  const m = useT()
  const t = m.settings.mcp.dialog
  const [name, setName] = useState(server?.name ?? '')
  const [transport, setTransport] = useState<'stdio' | 'http'>(server?.url ? 'http' : 'stdio')
  const [command, setCommand] = useState(server?.command ?? '')
  const [args, setArgs] = useState((server?.args ?? []).join('\n'))
  const [envText, setEnvText] = useState(toLines(server?.env, '='))
  const [url, setUrl] = useState(server?.url ?? '')
  const [headersText, setHeadersText] = useState(toLines(server?.headers, ': '))
  const [saving, setSaving] = useState(false)

  const trimmed = name.trim()
  const nameReason = trimmed ? nameError(trimmed, taken) : undefined
  const nameProblem = nameReason && m.errors.mcpName[nameReason]
  const parsedEnv = fromLines(envText, '=', m)
  const parsedHeaders = fromLines(headersText, ':', m)
  const valid =
    !!trimmed &&
    !nameProblem &&
    (transport === 'stdio' ? !!command.trim() && !parsedEnv.error : /^https?:\/\/\S+$/.test(url.trim()) && !parsedHeaders.error)
  const renamed = server && trimmed !== server.name

  const save = async () => {
    setSaving(true)
    await onSave(
      transport === 'stdio'
        ? {
            name: trimmed,
            transport,
            command: command.trim(),
            args: args
              .split('\n')
              .map((a) => a.trim())
              .filter(Boolean),
            env: parsedEnv.values,
          }
        : { name: trimmed, transport, url: url.trim(), headers: parsedHeaders.values },
    )
    setSaving(false)
  }

  return (
    <Dialog
      title={server ? t.editTitle(server.name) : t.addTitle}
      closeLabel={m.common.close}
      onClose={onClose}
      wide
      footer={
        <>
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!valid} loading={saving} onClick={() => void save()}>
            {m.settings.mcp.dialog.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t.name} error={nameProblem} hint={renamed ? m.settings.mcp.renamed : t.nameHint(trimmed || t.namePlaceholder)}>
          <Input value={name} autoFocus spellCheck={false} placeholder="github" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.transport}>
          <Select className="max-w-60" value={transport} onChange={(e) => setTransport(e.target.value as 'stdio' | 'http')}>
            <option value="stdio">{t.stdio}</option>
            <option value="http">{t.http}</option>
          </Select>
        </Field>
        {transport === 'stdio' ? (
          <>
            <Field label={t.command} hint={t.commandHint}>
              <Input value={command} spellCheck={false} className="font-mono text-small" placeholder="npx" onChange={(e) => setCommand(e.target.value)} />
            </Field>
            <Field label={t.args} hint={t.argsHint}>
              <Textarea
                rows={3}
                spellCheck={false}
                className="font-mono text-small"
                value={args}
                placeholder={'-y\n@modelcontextprotocol/server-filesystem\n/path/to/dir'}
                onChange={(e) => setArgs(e.target.value)}
              />
            </Field>
            <Field label={t.env} error={parsedEnv.error} hint={t.envHint(t.secrets)}>
              <Textarea
                rows={3}
                spellCheck={false}
                className="font-mono text-small"
                value={envText}
                placeholder="API_TOKEN=…"
                onChange={(e) => setEnvText(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label={t.url}>
              <Input
                value={url}
                spellCheck={false}
                className="font-mono text-small"
                placeholder="https://example.com/mcp"
                onChange={(e) => setUrl(e.target.value)}
              />
            </Field>
            <Field label={t.headers} error={parsedHeaders.error} hint={t.headersHint(t.secrets)}>
              <Textarea
                rows={3}
                spellCheck={false}
                className="font-mono text-small"
                value={headersText}
                placeholder="Authorization: Bearer …"
                onChange={(e) => setHeadersText(e.target.value)}
              />
            </Field>
          </>
        )}
      </div>
    </Dialog>
  )
}
