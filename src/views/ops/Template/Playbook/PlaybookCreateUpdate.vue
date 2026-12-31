<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import {
  GIT_CREDENTIALS_URL,
  REF_TYPES,
  SOURCE_TYPES,
  choiceValue,
  isFullSha,
  repositoryName,
  projectPayload
} from '@/utils/jms/gitProjects'
import CodeEditor from '@/components/Form/FormFields/CodeEditor'
import Variable from '@/views/ops/Template/components/Variable'
import { entryMode } from '@/utils/jms/playbookEntry'
import DefaultEntry from './components/DefaultEntry.vue'
import GitRefInput from './components/GitRefInput.vue'
import GitUrlInput from './components/GitUrlInput.vue'

export default {
  components: {
    GenericCreateUpdatePage
  },
  data() {
    const vm = this
    let suggestedName = ''
    let customName = false
    const isGit = (form) => choiceValue(form.source_type) === SOURCE_TYPES.git
    const fromRepository = (form) => isGit(form) && this.newProject && !form.manual_config
    const gitRequired = {
      required: true,
      validator: (rule, value, callback) => {
        callback(String(value || '').trim() ? undefined : new Error(vm.$t('Required')))
      },
      trigger: 'change'
    }
    return {
      url: '/api/v1/ops/projects/',
      newProject: true,
      managed: false,
      fields: [
        [
          this.$t('Basic'),
          [
            'name',
            'source_type',
            'manual_config',
            'kind',
            'default_entry',
            'initial_content',
            'variable'
          ]
        ],
        [
          this.$t('OpsGitProject.Repository'),
          ['git_url', 'git_credential', 'git_ref_type', 'git_ref', 'sync_before_run']
        ],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        manual_config: false,
        kind: 'script',
        variable: [],
        default_entry: '',
        initial_content: '',
        source_type: SOURCE_TYPES.builtin,
        git_ref_type: REF_TYPES.branch,
        git_ref: '',
        git_url: '',
        git_credential: null,
        sync_before_run: false
      },
      fieldsMeta: {
        name: {
          rules: [Required],
          on: {
            input: ([name]) => {
              customName = !!name && name !== suggestedName
            }
          }
        },
        manual_config: {
          type: 'switch',
          label: this.$t('OpsGitProject.ManualConfig'),
          helpText: this.$t('OpsGitProject.ManifestHelp'),
          hidden: (form) => !this.newProject || !isGit(form)
        },
        kind: {
          hidden: fromRepository,
          type: 'radio-group',
          label: this.$t('Type'),
          el: { disabled: false },
          options: [
            { label: this.$t('Script'), value: 'script' },
            { label: this.$t('Playbook'), value: 'playbook' }
          ],
          on: {
            change: ([kind], updateForm) => {
              this.fieldsMeta.default_entry.el.kind = kind
              this.fieldsMeta.initial_content.el.options.mode = 'shell'
              updateForm({ default_entry: '' })
            }
          }
        },
        default_entry: {
          component: DefaultEntry,
          hidden: (form) =>
            fromRepository(form) || (!this.newProject && !this.fieldsMeta.default_entry.el.project),
          label: this.$t('OpsJobConsole.DefaultEntry'),
          el: { project: '', kind: 'script', git: false, disabled: false },
          on: {
            input: ([entry]) => {
              this.fieldsMeta.initial_content.el.options.mode = entryMode(entry || 'main.sh')
            }
          }
        },
        initial_content: {
          component: CodeEditor,
          label: this.$t('OpsLibrary.Script'),
          el: { options: { mode: 'shell', autofocus: false, height: '220px' } },
          hidden: (form) => !this.newProject || form.kind !== 'script' || isGit(form)
        },
        variable: {
          component: Variable,
          label: this.$t('OpsJobParameters.Parameters'),
          hidden: (form) => !this.newProject || fromRepository(form)
        },
        source_type: {
          type: 'radio-group',
          label: this.$t('OpsGitProject.Source'),
          helpText: this.$t('OpsGitProject.SourceHelp'),
          options: [
            { label: this.$t('OpsGitProject.SourceBuiltin'), value: SOURCE_TYPES.builtin },
            { label: this.$t('OpsGitProject.SourceGit'), value: SOURCE_TYPES.git }
          ],
          el: { disabled: false },
          on: {
            change: ([source]) => {
              this.fieldsMeta.default_entry.el.git = source === SOURCE_TYPES.git
            }
          }
        },
        git_url: {
          component: GitUrlInput,
          label: this.$t('OpsGitProject.Url'),
          helpText: this.$t('OpsGitProject.UrlHelp'),
          hidden: (form) => !isGit(form),
          rules: [gitRequired],
          el: { credential: null },
          on: {
            change: ([url], updateForm) => {
              if (!this.newProject || customName) return
              suggestedName = repositoryName(url)
              if (suggestedName) updateForm({ name: suggestedName })
            },
            refs: ([refs]) => {
              this.fieldsMeta.git_ref.el.refs = refs
            }
          }
        },
        git_credential: {
          label: this.$t('OpsGitProject.Credential'),
          helpText: this.$t('OpsGitProject.CredentialHelp'),
          hidden: (form) => !isGit(form),
          el: {
            multiple: false,
            clearable: true,
            value: [],
            ajax: {
              url: GIT_CREDENTIALS_URL,
              transformOption: (item) => ({ label: item.name, value: item.id })
            }
          },
          on: {
            change: ([value]) => {
              this.fieldsMeta.git_url.el.credential = value || null
            }
          }
        },
        git_ref_type: {
          type: 'radio-group',
          label: this.$t('OpsGitProject.RefType'),
          options: [
            { label: this.$t('OpsGitProject.Branch'), value: REF_TYPES.branch },
            { label: this.$t('OpsGitProject.Tag'), value: REF_TYPES.tag },
            { label: this.$t('OpsGitProject.Commit'), value: REF_TYPES.commit }
          ],
          hidden: (form) => !isGit(form),
          on: {
            change: ([value], updateForm) => {
              // Branch, tag and commit names do not carry over.
              this.fieldsMeta.git_ref.el.refType = value
              updateForm({ git_ref: '' })
            }
          }
        },
        git_ref: {
          component: GitRefInput,
          label: this.$t('OpsGitProject.Ref'),
          helpText: this.$t('OpsGitProject.RefHelp'),
          hidden: (form) => !isGit(form),
          el: { refType: REF_TYPES.branch, refs: null },
          rules: [
            gitRequired,
            {
              validator: (rule, value, callback) => {
                const commit = this.fieldsMeta.git_ref.el.refType === REF_TYPES.commit
                callback(
                  commit && value && !isFullSha(value)
                    ? new Error(this.$t('OpsGitProject.CommitInvalid'))
                    : undefined
                )
              },
              trigger: 'change'
            }
          ]
        },
        sync_before_run: {
          type: 'switch',
          label: this.$t('OpsGitProject.SyncBeforeRun'),
          helpText: this.$t('OpsGitProject.SyncBeforeRunHelp'),
          hidden: (form) => !isGit(form)
        }
      },
      createSuccessNextRoute: {
        name: 'ProjectList'
      },
      updateSuccessNextRoute: {
        name: 'ProjectList'
      },
      createSuccessMsg: 'CreateSuccessMsg',
      // Called on the form: `this` is the form component.
      afterGetFormValue(value) {
        const update = this.isUpdateMethod()
        const source = choiceValue(value.source_type) || SOURCE_TYPES.builtin
        const refType = choiceValue(value.git_ref_type) || REF_TYPES.branch
        // The source is chosen on create (a clone may choose again).
        vm.newProject = !update && this.action !== 'clone'
        const kind = choiceValue(value.kind) || 'playbook'
        vm.managed = Boolean(update && value.manifest)
        vm.fieldsMeta.kind.el.disabled =
          !vm.newProject && !(update && source === SOURCE_TYPES.git && !value.latest_revision)
        vm.fieldsMeta.default_entry.helpText = vm.managed ? vm.$t('OpsGitProject.Managed') : ''
        Object.assign(vm.fieldsMeta.default_entry.el, {
          project: update ? value.id || this.getUpdateId() : '',
          kind,
          disabled: vm.managed,
          git: source === SOURCE_TYPES.git
        })
        vm.fieldsMeta.source_type.el.disabled = update
        vm.fieldsMeta.git_ref.el.refType = refType
        vm.fieldsMeta.git_url.el.credential = value.git_credential || null
        return { ...value, kind, source_type: source, git_ref_type: refType }
      },
      cleanFormValue(value) {
        const isClone = this?.action === 'clone'
        if (isClone) {
          value?.variable?.map((item) => {
            delete item.id
            delete item.playbook
            delete item.job
          })
        }
        const data = projectPayload(value, {
          update: this.isUpdateMethod(),
          managed: vm.managed,
          auto: fromRepository(value)
        })
        if (!vm.newProject || data.kind !== 'script' || isGit(value) || !data.initial_content) {
          delete data.initial_content
        }
        // A new Git project syncs for the first time right after it is created.
        vm.createSuccessMsg =
          !this.isUpdateMethod() && data.source_type === SOURCE_TYPES.git
            ? this.$t('OpsGitProject.CreatedSyncing')
            : 'CreateSuccessMsg'
        return data
      }
    }
  }
}
</script>

<style scoped></style>
