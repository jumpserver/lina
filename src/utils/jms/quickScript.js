// "Save as script" of the quick command page: a new script in a workspace where the user
// edits, or the draft of the script the command was loaded from.
// Kept free of app imports so it can be unit tested with the Node test runner.
import { getWorkspacePerms, WORKSPACE_HEADER } from './opsWorkspace.js'

export const SCRIPTS_URL = '/api/v1/ops/scripts/'
const PROJECTS_URL = '/api/v1/ops/projects/'
export const SAVE_AS_NEW = 'new'
export const UPDATE_SOURCE = 'update'

// Modules without an executable file extension still use the script API.
export function scriptEntry(module) {
  return { shell: 'main.sh', python: 'main.py', win_shell: 'main.ps1' }[module] || ''
}

export function projectFileUrl(id) {
  return '/api/v1/ops/project/' + id + '/file/'
}

export function scriptSaveOptions(vm, source, module, workspaces) {
  const project = Boolean(scriptEntry(module) && vm.$hasPerm('ops.add_project'))
  const updatePerm = source?.projectEntry ? 'ops.change_project' : 'ops.change_script'
  return {
    project,
    canCreate: project || vm.$hasPerm('ops.add_script'),
    canUpdate: vm.$hasPerm(updatePerm) && canUpdateSource(source, workspaces, module)
  }
}

// The script a quick command was loaded from, as the save dialog needs it.
export function scriptSource(script) {
  if (!script?.id) return null
  return {
    id: script.id,
    name: script.name || '',
    comment: script.comment || '',
    workspaceId: script.workspace_id || '',
    ...(script.projectEntry && {
      projectEntry: script.projectEntry,
      module: script.module?.value ?? script.module,
      git: (script.source_type?.value ?? script.source_type) === 'git'
    })
  }
}

// Whether the user can update the draft of `source`: the edit role in its workspace.
export function canUpdateSource(source, workspaces, module) {
  if (source?.projectEntry && (source.git || source.module !== module)) return false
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
export function buildSaveScriptRequest({
  mode,
  source,
  target,
  form,
  module,
  args,
  variables,
  project = true
}) {
  if (mode === UPDATE_SOURCE) {
    if (!source?.id) throw new Error('No script to update')
    if (source.projectEntry) {
      if (source.git || source.module !== module) {
        throw new Error('Cannot update this project entry')
      }
      return {
        method: 'patch',
        url: projectFileUrl(source.id),
        data: { key: source.projectEntry, content: args },
        config: workspaceConfig(source.workspaceId)
      }
    }
    return {
      method: 'patch',
      url: `${SCRIPTS_URL}${source.id}/`,
      data: { module, args },
      config: workspaceConfig(source.workspaceId)
    }
  }
  const entry = project && scriptEntry(module)
  const data = {
    name: String(form?.name ?? '').trim(),
    comment: form?.comment ?? '',
    ...(entry ? { kind: 'script', default_entry: entry, initial_content: args } : { module, args })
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
  return {
    method: 'post',
    url: entry ? PROJECTS_URL : SCRIPTS_URL,
    data,
    config: workspaceConfig(target?.id)
  }
}

// Secret parameters lose their default value when saved as a new script.
export function hasSecretParameters(variables) {
  return (variables || []).some((item) => (item?.type?.value ?? item?.type) === 'secret')
}
