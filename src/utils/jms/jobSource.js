import { idOf } from './targets.js'

// Commands and script references share the API type "adhoc".
export function jobSourceOf(job) {
  const type = job.type?.value ?? job.type
  if (type === 'playbook') return 'playbook'
  return job.script ? 'script' : 'inline'
}

export function jobSourceOptions(t) {
  return [
    { value: 'inline', label: t('Command') },
    { value: 'script', label: t('OpsRevision.ScriptReference') },
    { value: 'playbook', label: t('PlaybookProject') }
  ]
}

export function jobSourceLabel(t, job) {
  const source = jobSourceOf(job)
  return jobSourceOptions(t).find((option) => option.value === source).label
}

// Explicitly clear inactive references on PATCH. A hidden field can still hold a
// selection when the user switches the execution source in the form.
export function jobSourcePayload(form) {
  const { execution_source: source = 'inline', ...data } = form
  delete data.playbook
  data.type = source === 'playbook' ? 'playbook' : 'adhoc'
  data.script = source === 'script' ? idOf(form.script) : null
  if (!data.script) data.script_revision = null
  if (source !== 'inline') data.args = ''
  if (source === 'playbook') {
    data.project = idOf(form.project)
    data.chdir = ''
  } else {
    data.project = null
    data.project_revision = null
    data.playbook_entry = ''
  }
  return data
}
