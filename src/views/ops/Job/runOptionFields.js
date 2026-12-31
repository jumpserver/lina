import { TagInput } from '@/components/Form/FormFields'
import {
  invalidTags,
  MAX_FORKS,
  MAX_VERBOSITY,
  RUN_OPTION_FIELDS,
  supportsTags
} from '@/utils/jms/runOptions'

export const RUN_OPTION_FIELD_NAMES = Object.keys(RUN_OPTION_FIELDS)

function tagRule(t) {
  return {
    validator: (rule, value, callback) => {
      const invalid = invalidTags(value || [])
      if (invalid.length) {
        callback(new Error(t('OpsRunOptions.InvalidTags', { tags: invalid.join(', ') })))
      } else {
        callback()
      }
    },
    trigger: 'change'
  }
}

/**
 * Form fields of the Ansible run options (see utils/jms/runOptions). `getJobType` returns
 * the job type for the current form value; tags only apply to playbooks.
 */
export function runOptionFieldsMeta(t, getJobType) {
  const verbosityOptions = Array.from({ length: MAX_VERBOSITY + 1 }, (_, level) => ({
    label: level ? `-${'v'.repeat(level)}` : t('OpsRunOptions.VerbosityDefault'),
    value: level
  }))
  const tagsHidden = (form) => !supportsTags(getJobType(form))
  return {
    run_check: {
      type: 'switch',
      label: t('OpsRunOptions.DryRun'),
      helpText: t('OpsRunOptions.DryRunHelp')
    },
    run_diff: {
      type: 'switch',
      label: t('OpsRunOptions.Diff'),
      helpText: t('OpsRunOptions.DiffHelp')
    },
    run_limit: {
      component: TagInput,
      label: t('OpsRunOptions.Limit'),
      helpText: t('OpsRunOptions.LimitHelp'),
      el: { value: [], placeholder: t('OpsRunOptions.Limit') }
    },
    run_tags: {
      component: TagInput,
      label: t('OpsRunOptions.Tags'),
      helpText: t('OpsRunOptions.TagsHelp'),
      hidden: tagsHidden,
      rules: [tagRule(t)],
      el: { value: [], placeholder: t('OpsRunOptions.Tags') }
    },
    run_skip_tags: {
      component: TagInput,
      label: t('OpsRunOptions.SkipTags'),
      helpText: t('OpsRunOptions.SkipTagsHelp'),
      hidden: tagsHidden,
      rules: [tagRule(t)],
      el: { value: [], placeholder: t('OpsRunOptions.SkipTags') }
    },
    run_forks: {
      type: 'input-number',
      label: t('OpsRunOptions.Forks'),
      helpText: t('OpsRunOptions.ForksHelp'),
      el: { min: 1, max: MAX_FORKS, step: 1, stepStrictly: true, controlsPosition: 'right' }
    },
    run_verbosity: {
      type: 'radio-group',
      label: t('OpsRunOptions.Verbosity'),
      helpText: t('OpsRunOptions.VerbosityHelp'),
      options: verbosityOptions
    }
  }
}
