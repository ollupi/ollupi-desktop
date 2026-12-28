// A conversation adds rules to the workspace and profile layers. Only its
// own settings are edited here. The inherited mode is a preview, never saved.
import type { ThreadRow } from '@ollupi/protocol'
import { updateThreadPermissions } from '../../domains/conversation'
import { useUserPolicy } from '../../domains/settings'
import { useWorkspace } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { threadTitle } from '../../i18n/format'
import { PermissionEditor } from '../settings/PermissionEditor'
import { SidePanel } from './SidePanel'

export function PermissionsPanel({ thread }: { thread: ThreadRow }) {
  const m = useT()
  const t = m.settings.permissions
  const workspace = useWorkspace(thread.workspaceId)
  const profile = useUserPolicy()
  const online = useConnection((s) => s.gateway === 'connected')
  const inherited = workspace?.settings.approvalPolicy ?? profile
  return (
    <SidePanel panel="permissions" title={t.thread.title} closeLabel={t.thread.close} bare>
      <PermissionEditor
        key={thread.id}
        value={thread.settings}
        inheritFrom={workspace?.settings.approvalPolicy ? t.fromWorkspace : t.fromAgent}
        panel={{ title: threadTitle(m, thread), inherited, online }}
        onSave={(s) => updateThreadPermissions(thread.id, s)}
      />
    </SidePanel>
  )
}
