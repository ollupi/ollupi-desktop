import type { ApprovalPolicy } from '@ollupi/protocol'
import type { Messages } from '../i18n'

export type PermissionMode = Exclude<ApprovalPolicy, 'never'>

/** Preview only. Inheriting sends no explicit policy. */
export const defaultPermissionMode: PermissionMode = 'on-request'

// Old settings may arrive from a cached workspace or a previous server.
export function permissionMode(value: ApprovalPolicy | undefined): PermissionMode | undefined {
  return value === 'never' ? 'full-access' : value
}

export function approvalPolicies(m: Messages): { value: PermissionMode; label: string; hint: string }[] {
  const policies = m.settings.permissions.policies
  return [
    { value: 'untrusted', ...policies.untrusted },
    { value: 'on-request', ...policies.onRequest },
    { value: 'full-access', ...policies.fullAccess },
  ]
}
