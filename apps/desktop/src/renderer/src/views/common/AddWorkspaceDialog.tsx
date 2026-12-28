import { Button, Dialog, Field, Input, Tabs } from '@ollupi/ui'
import { FolderOpen, GitBranch, Monitor } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useEnvironment, useLocalFolderEnvironmentId } from '../../domains/environments'
import { createWorkspace, useAddingWorkspace } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { run } from '../../gateway/run'
import { useT } from '../../i18n'
import { activeServerIsManaged, desktop } from '../../platform/desktop'

export function AddWorkspaceDialog() {
  const open = useAddingWorkspace((s) => s.open)
  return open ? <Adding onClose={() => useAddingWorkspace.setState({ open: false })} /> : null
}

function Adding({ onClose }: { onClose(): void }) {
  const m = useT()
  const t = m.workspaces.add
  const [mode, setMode] = useState<'repository' | 'folder'>('repository')
  const [githubUrl, setGitHubUrl] = useState('')
  const [path, setPath] = useState('')
  const [pending, setPending] = useState<'choose' | 'add'>()
  const online = useConnection((s) => s.gateway === 'connected')
  const [managed, setManaged] = useState<boolean>()
  const environmentId = useLocalFolderEnvironmentId()
  const environment = useEnvironment(environmentId)
  useEffect(() => {
    let live = true
    void activeServerIsManaged().catch(() => false).then((value) => { if (live) setManaged(value) })
    return () => { live = false }
  }, [])
  const canChooseFolder = managed && !!environmentId
  const chooseFolder = async () => {
    setPending('choose')
    const selected = await run((e) => e.workspace.add, () => desktop.local.chooseWorkspaceFolder())
    if (selected) setPath(selected)
    setPending(undefined)
  }
  const source = mode === 'repository'
    ? githubUrl.trim() && { githubUrl: githubUrl.trim() }
    : canChooseFolder && environmentId && path && { environmentId, path }
  const add = async () => {
    if (!online || !source || pending) return
    setPending('add')
    await createWorkspace(source)
    setPending(undefined)
  }
  return (
    <Dialog
      title={t.title}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!online || !source || !!pending} loading={pending === 'add'} onClick={() => void add()}>{t.add}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Tabs<typeof mode> value={mode} onChange={(value) => { if (!pending) setMode(value) }} label={t.source} tabs={[
          { id: 'repository', label: t.repository, icon: <GitBranch size={16} aria-hidden /> },
          { id: 'folder', label: t.localFolder, icon: <FolderOpen size={16} aria-hidden /> },
        ]} />
        <div id={`panel-${mode}`} role="tabpanel" aria-labelledby={`tab-${mode}`} className="min-h-28">
          {mode === 'repository' ? (
            <Field label={t.githubRepository} hint={t.description}>
              <Input size="lg" autoCapitalize="none" spellCheck={false} required placeholder="https://github.com/owner/repository"
                disabled={!!pending} value={githubUrl} onChange={(e) => setGitHubUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void add() }} />
            </Field>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <span className="flex min-w-0 flex-1 items-center gap-2 text-ui font-medium">
                  <Monitor size={16} className="shrink-0 text-fg-muted" aria-hidden />
                  <span className="wrap-anywhere">{canChooseFolder ? environment?.name : t.localFolder}</span>
                </span>
                <Button icon={<FolderOpen size={16} aria-hidden />} disabled={!online || !canChooseFolder || !!pending}
                  loading={pending === 'choose'} onClick={() => void chooseFolder()}>{path ? t.changeFolder : t.chooseFolder}</Button>
              </div>
              {path && <p className="selectable rounded-lg bg-selected px-3 py-2 font-mono text-small wrap-anywhere" dir="auto">{path}</p>}
              <p className="text-small text-fg-muted">{managed !== undefined && !canChooseFolder && online ? t.localUnavailable : t.localHint}</p>
            </div>
          )}
        </div>
        {!online && <p role="status" className="text-small text-fg-muted">{m.shell.connection.reconnecting}</p>}
      </div>
    </Dialog>
  )
}
