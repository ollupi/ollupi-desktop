import type { WorkspaceRow } from '@ollupi/protocol'
import { Button, Dialog, Field, Input, Tabs, Textarea } from '@ollupi/ui'
import { ArrowUpRight, ChevronRight, FolderOpen, GitBranch, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useId, useState } from 'react'
import { useUserPolicy } from '../../domains/settings'
import { linkWorkspaceRepository, renameWorkspace, updateWorkspaceInstructions, updateWorkspacePermissions } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { workspaceName } from '../../i18n/format'
import { PermissionEditor } from './PermissionEditor'

/** ollupi takes at most this many characters of a workspace's instructions. */
const MAX_INSTRUCTIONS = 20_000

/** A workspace's name, folder, instructions and permissions. The Super
 * Agent's hub is named by the app and its folder holds no project, so it
 * has only its instructions and permissions; a scratch workspace is its
 * environment's own folder, which stays, so it has those too. */
export function WorkspaceSettingsDialog({ workspace, onClose }: { workspace: WorkspaceRow; onClose(): void }) {
  const m = useT()
  const t = m.settings.permissions.workspace
  const online = useConnection((s) => s.gateway === 'connected')
  const inherited = useUserPolicy()
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = useState<'general' | 'permissions'>('general')
  const instructionId = useId()
  const hub = workspace.kind === 'hub'
  const own = hub || workspace.kind === 'scratch'
  const sshRepo = /^git@github\.com:([\w.-]+\/[\w.-]+)$/.exec(workspace.githubUrl ?? '')
  const repositoryLink = sshRepo ? `https://github.com/${sshRepo[1]?.replace(/\.git$/, '')}`
    : workspace.githubUrl?.startsWith('https://github.com/') ? workspace.githubUrl : undefined
  const [githubUrl, setGitHubUrl] = useState('')
  const [linking, setLinking] = useState(false)
  const [name, setName] = useState(workspace.name)
  const [instructions, setInstructions] = useState(workspace.instructions ?? '')
  const saveInstructions = () => {
    if (online && instructions.trim() !== (workspace.instructions ?? '').trim()) void updateWorkspaceInstructions(workspace.id, instructions.trim())
  }
  const rename = () => {
    const next = name.trim()
    if (!next) setName(workspace.name)
    else if (online && next !== workspace.name) void renameWorkspace(workspace.id, next)
  }
  const linkRepository = async () => {
    if (!online || !githubUrl.trim() || linking) return
    setLinking(true)
    await linkWorkspaceRepository(workspace.id, githubUrl.trim())
    setLinking(false)
  }
  const close = () => {
    if (!online && (name.trim() !== workspace.name || instructions.trim() !== (workspace.instructions ?? '').trim())) {
      if (!confirm(t.discardOffline)) return
    } else if (dirty && !confirm(t.discard)) return
    // Escape and a click on the backdrop can unmount the field before blur.
    if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) {
      document.activeElement.blur()
    }
    onClose()
  }
  return (
    <Dialog title={hub ? t.hubTitle : t.title} closeLabel={m.common.close} onClose={close}>
      <div className="flex flex-col gap-4">
        <Tabs<typeof tab> label={t.title} value={tab} onChange={setTab} tabs={[
          { id: 'general', label: t.general, icon: <SlidersHorizontal size={16} aria-hidden /> },
          { id: 'permissions', label: t.permissions, icon: <ShieldCheck size={16} aria-hidden />, detail: dirty ? m.settings.permissions.thread.unsaved : undefined },
        ]} />
        {!online && <p role="status" className="text-small text-fg-muted">{m.settings.permissions.thread.offline}</p>}
        <div hidden={tab !== 'general'} id="panel-general" role="tabpanel" aria-labelledby="tab-general">
          <div className="flex flex-col gap-4">
            {!own && (
              <>
                <Field label={t.name}>
                  <Input size="lg" value={name} readOnly={!online} onChange={(e) => setName(e.target.value)} onBlur={rename}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
                </Field>
                {repositoryLink ? (
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2 text-ui font-medium"><GitBranch size={16} aria-hidden />{m.workspaces.add.repository}</span>
                    <a className="flex items-start gap-1 rounded-sm text-small text-fg-muted underline underline-offset-2 hover:text-fg focus-visible:ring-3 focus-visible:ring-focus"
                      href={repositoryLink} target="_blank" rel="noreferrer">
                      <span className="wrap-anywhere">{workspace.githubUrl}</span>
                      <ArrowUpRight size={14} className="shrink-0" aria-hidden />
                    </a>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {workspace.rootPath && (
                      <>
                        <span className="flex items-center gap-2 text-ui font-medium"><FolderOpen size={16} aria-hidden />{t.folder}</span>
                        <span className="selectable font-mono text-small wrap-anywhere text-fg-muted">{workspace.rootPath}</span>
                      </>
                    )}
                    {workspace.kind === 'project' && (
                      <details className="group/link">
                        <summary className="flex min-h-7 w-fit cursor-pointer list-none items-center gap-1 rounded-lg text-small font-medium hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none">
                          <ChevronRight size={14} aria-hidden className="group-open/link:rotate-90" />
                          {m.workspaces.add.linkRepository}
                        </summary>
                        <form className="mt-2 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void linkRepository() }}>
                          <div className="min-w-0 flex-1">
                            <Field label={m.workspaces.add.githubRepository}>
                              <Input autoCapitalize="none" spellCheck={false} placeholder="https://github.com/owner/repository"
                                disabled={linking} value={githubUrl} onChange={(e) => setGitHubUrl(e.target.value)} />
                            </Field>
                          </div>
                          <Button type="submit" disabled={!online || !githubUrl.trim()} loading={linking}>{m.workspaces.add.linkRepository}</Button>
                        </form>
                      </details>
                    )}
                  </div>
                )}
              </>
            )}
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor={instructionId} className="text-ui font-medium">{t.instructions}</label>
                <span className="text-small text-fg-muted tabular-nums">{instructions.length.toLocaleString()} / {MAX_INSTRUCTIONS.toLocaleString()}</span>
              </div>
              <Textarea id={instructionId} className="min-h-20 max-h-60 resize-y" rows={3} readOnly={!online}
                value={instructions} maxLength={MAX_INSTRUCTIONS} placeholder={t.instructionsPlaceholder}
                onChange={(e) => setInstructions(e.target.value)} onBlur={saveInstructions} />
              <p className="text-small text-fg-muted">{hub ? t.hubInstructionsHint : t.instructionsHint} {own ? t.instructionsSave : t.autosave}</p>
            </div>
          </div>
        </div>
        {/* Keep edits mounted while checking the workspace's folder and instructions. */}
        <div className={own ? undefined : 'min-h-80'} hidden={tab !== 'permissions'} id="panel-permissions" role="tabpanel" aria-labelledby="tab-permissions">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h3 className="text-ui font-semibold wrap-anywhere">{workspaceName(m, workspace)}</h3>
              <p className="text-small text-fg-muted">{t.intro}</p>
            </div>
            <PermissionEditor value={workspace.settings} inheritFrom={m.settings.permissions.fromAgent}
              workspace={{ online, inherited, onDirty: setDirty }} onSave={(s) => updateWorkspacePermissions(workspace.id, s)} />
          </div>
        </div>
      </div>
    </Dialog>
  )
}
