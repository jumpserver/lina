import i18n from '@/i18n/i18n'
import { riskActions } from './const'

const labels = {
  change_password: i18n.t('RiskBatch.ChangePassword'),
  add_account: i18n.t('RiskBatch.AddAccount'),
  change_password_add: i18n.t('RiskBatch.ChangeAndAdd'),
  delete_remote: i18n.t('RiskBatch.DeleteRemote'),
  delete_both: i18n.t('RiskBatch.DeleteBoth'),
  delete_account: i18n.t('DeleteAccount')
}

export const accountActions = Object.keys(labels).map((name) => ({
  name,
  icon: riskActions.find((action) => action.name === name).icon,
  label: labels[name],
  danger: name.startsWith('delete_')
}))

export function actionLabel(name) {
  return labels[name] || riskActions.find((action) => action.name === name)?.label || name
}

const endpoint = '/api/v1/accounts/account-risks/'
const options = { disableFlashErrorMsg: true }

export async function loadPlan(client, rows) {
  const plan = new Map()
  for (let start = 0; start < rows.length; start += 500) {
    const ids = rows.slice(start, start + 500).map((row) => row.id)
    const results = await client.post(endpoint + 'batch-plan/', { ids }, options)
    for (const { id, actions } of results) plan.set(id, actions)
  }
  return plan
}

// Reviews are per risk. Only account operations can share one execution and result.
export function groupRisks(rows, plan, action) {
  const groups = new Map()
  for (const row of rows) {
    if (!plan.get(row.id)?.includes(action)) continue
    const key = labels[action] ? JSON.stringify([row.asset.id, row.username]) : row.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return Array.from(groups.values())
}

export function submitGroup(client, group, action, comment) {
  const data = { ids: group.map((row) => row.id), action }
  if (comment && ['close', 'ignore'].includes(action)) data.comment = comment
  return client.post(endpoint + 'batch-handle/', data, options)
}
