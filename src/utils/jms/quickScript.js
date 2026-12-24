// "Save as script" of the quick command page: a new script in a workspace where the user
// edits, or the draft of the script the command was loaded from.
// Kept free of app imports so it can be unit tested with the Node test runner.
import { getWorkspacePerms, WORKSPACE_HEADER } from './opsWorkspace.js'

export const SCRIPTS_URL = '/api/v1/ops/scripts/'
export const SAVE_AS_NEW = 'new'
export const UPDATE_SOURCE = 'update'

// The script a quick command was loaded from, as the save dialog needs it.
export function scriptSource(script) {
  if (!script?.id) return null
  return {
    id: script.id,
    name: script.name || '',
    comment: script.comment || '',
    workspaceId: script.workspace_id || ''
  }
}

// Whether the user can update the draft of `source`: the edit role in its workspace.
export function canUpdateSource(source, workspaces) {
  if (!source?.workspaceId) return false
  const workspace = (workspaces || []).find((item) => item.id === source.workspaceId)
  return Boolean(workspace && getWorkspacePerms(workspace).edit)
}

function workspaceConfig(workspaceId) {
  return workspaceId ? { headers: { [WORKSPACE_HEADER]: workspaceId } } : { workspace: false }
}

/**
 * The request saving the command.
 * - `new`: a script in `target` with the module, the command and the parameter definitions
 *   (without secret defaults, which the page never had);
 * - `update`: the module and command of the source script's draft; its parameters stay.
 */
export function buildSaveScriptRequest({ mode, source, target, form, module, args, variables }) {
  if (mode === UPDATE_SOURCE) {
    if (!source?.id) throw new Error('No script to update')
    return {
      method: 'patch',
      url: `${SCRIPTS_URL}${source.id}/`,
      data: { module, args },
      config: workspaceConfig(source.workspaceId)
    }
  }
  const data = {
    name: String(form?.name ?? '').trim(),
    comment: form?.comment ?? '',
    module,
    args
  }
  const definitions = (variables || []).map((item) => {
    const copy = { ...item }
    for (const key of ['id', 'script', 'project', 'job_template', 'adhoc', 'playbook', 'job']) {
      delete copy[key]
    }
    delete copy.secret_default
    return copy
  })
  if (definitions.length) data.variable = definitions
  return { method: 'post', url: SCRIPTS_URL, data, config: workspaceConfig(target?.id) }
}

// Secret parameters lose their default value when saved as a new script.
export function hasSecretParameters(variables) {
  return (variables || []).some((item) => (item?.type?.value ?? item?.type) === 'secret')
}
