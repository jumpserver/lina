import { idOf } from './targets.js'

// Commands and script references share the API type "adhoc".
export function jobSourceOf(job) {
  const type = job.type?.value ?? job.type
  if (job.script || job.project || job.playbook || type === 'playbook') return 'project'
  return 'inline'
}

export function jobSourceOptions(t) {
  return [
    { value: 'inline', label: t('Command') },
    { value: 'project', label: t('OpsJobConsole.UseProject') }
  ]
}

export function jobSourceLabel(t, job) {
  const source = jobSourceOf(job)
  return jobSourceOptions(t).find((option) => option.value === source).label
}

export function jobCodeLabel(t, job) {
  const source = job.code_source
  const name = source?.name || job.module?.label || job.module?.value || job.module || '-'
  if (source?.version) return name + ' v' + source.version
  return source?.name ? name + ' · ' + t('OpsRevision.LatestPublished') : name
}

// Explicitly clear inactive references on PATCH. A hidden field can still hold a
// selection when the user switches the execution source in the form.
export function jobSourcePayload(form) {
  const { execution_source: source = 'inline', ...data } = form
  delete data.playbook
  delete data.resource
  const script =
    source === 'script' || (source === 'project' && idOf(form.script) && !idOf(form.project))
  const project = !script && (source === 'project' || source === 'playbook')
  delete data.project_module
  delete data.detected_module
  data.type = project && form.type !== 'adhoc' ? 'playbook' : 'adhoc'
  data.script = script ? idOf(form.script) : null
  if (!data.script) data.script_revision = null
  if (source !== 'inline') data.args = ''
  if (project) {
    data.project = idOf(form.project)
    if (data.type === 'playbook') data.chdir = ''
    else data.module = form.project_module === 'auto' ? null : form.project_module || null
  } else {
    data.project = null
    data.project_revision = null
    data.playbook_entry = ''
  }
  return data
}
