<template>
  <div v-loading="loading">
    <el-alert v-if="loadError" type="error" :closable="false" show-icon>
      {{ $t($route.query.form_id ? 'TicketFormLoadFailed' : 'TicketReapplyLoadFailed') }}
      <el-button link type="primary" @click="initialize">{{ $t('Retry') }}</el-button>
    </el-alert>
    <component :is="plugin.form" v-if="!loading && !loadError && plugin.form" ref="form" />
    <el-alert
      v-else-if="selectedPlugin?.custom_form"
      :title="$t('TicketUnsupportedForm')"
      type="error"
      :closable="false"
    />
    <GenericCreateUpdatePage
      v-else-if="formReady"
      :key="selectedType"
      ref="form"
      :go-back="goBackFromTicket"
      :title="
        editingTemplate
          ? $t('TicketEditTemplate')
          : $t('TicketApplyTitle', { type: typeLabel(selectedPlugin) })
      "
      :initial="initial"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :clean-form-value="cleanFormValue"
      :perform-submit="performSubmit"
      :create-success-next-route="{ name: 'MyTicketList' }"
      :has-detail-in-msg="false"
      :has-save-continue="false"
      :default-button="!editingTemplate"
      :submit-btn-text="$t('TicketSubmitApplication')"
      :can-submit="workflowReady && !pendingAccounts && !savingKind && !submitted"
      :more-buttons="ticketFormButtons"
      url="/api/v1/tickets/tickets/open/"
    >
      <template #form-header>
        <el-alert v-if="invalidWorkflow" type="warning" :closable="false" show-icon>
          {{ $t('TicketFormInvalidWorkflow') }}
        </el-alert>
        <el-alert v-if="prefillWarnings" type="warning" :closable="false" show-icon>
          {{ $t('TicketReapplyInvalidResources') }}
        </el-alert>
        <p v-if="selectedPlugin?.execution_mode === 'approval_only'" class="ticket-form-notice">
          {{ $t('TicketApprovalOnlyHint') }}
        </p>
        <p v-else-if="plugin.summary" class="ticket-form-notice">{{ $t(plugin.summary) }}</p>
      </template>
      <template v-if="newTemplateName !== null" #form-actions="{ getValues }">
        <TicketTemplateBar
          :initial-name="newTemplateName"
          :saving="savingKind === 'template'"
          :uploading="transferUploading"
          :has-files="hasTicketFiles(getValues())"
          @cancel="newTemplateName = null"
          @save="saveNewTemplate($event, getValues)"
        />
      </template>
    </GenericCreateUpdatePage>
    <el-alert v-if="availabilityFailed" type="error" :closable="false">
      {{ $t('TicketResourceLoadFailed') }}
      <el-button link type="primary" @click="retryResourceAvailability">{{
        $t('Retry')
      }}</el-button>
    </el-alert>
  </div>
</template>

<script>
import TicketTemplateBar from '../components/TicketTemplateBar.vue'
import { mapGetters, mapState } from 'vuex'
import { GenericCreateUpdatePage } from '@/layout/components'
import Select2 from '@/components/Form/FormFields/Select2'
import BasicTree from '@/components/Form/FormFields/BasicTree.vue'
import { Required, RequiredChange } from '@/components/Form/DataForm/rules'
import { getTicketPlugin, configurePluginField } from './registry'
import { getTicketTypeLabel } from '../const'
import { buildRequestPayload } from './form'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import resourceAvailability from './resourceAvailability'
import savedForm from './savedForm'
import TicketTransferFiles from '../components/TicketTransferFiles.vue'
import TicketWorkflowSelect from '../components/TicketWorkflowSelect.vue'
import TicketAttachmentUpload from '../components/TicketAttachmentUpload.vue'

export default {
  mixins: [resourceAvailability, savedForm],
  components: { GenericCreateUpdatePage, TicketTemplateBar },
  data() {
    return {
      loading: true,
      formReady: false,
      loadError: false,
      sourceTicket: null,
      prefillWarnings: false,
      invalidWorkflow: false,
      plugins: [],
      selectedType: 'apply_asset',
      flowRequest: 0,
      selectedOrgId: '',
      accountStates: {},
      secretType: '',
      transferDirection: 'upload',
      fields: [],
      fieldsMeta: {},
      initial: {}
    }
  },
  computed: {
    workflowReady() {
      const field = this.fieldsMeta.workflow_id?.el
      return Boolean(field?.options.length) && !field.loading && !field.failed
    },
    ...mapGetters(['currentOrg']),
    ...mapState({ organizations: (state) => state.users.noRootWorkbenchOrgs }),
    plugin() {
      return getTicketPlugin(this.selectedType)
    },
    accountFields() {
      return this.selectedPlugin?.fields.filter((field) => field.resource === 'account') || []
    },
    pendingAccounts() {
      return Object.values(this.accountStates).some((state) => state.selected?.length)
    },
    selectedPlugin() {
      return this.plugins.find((plugin) => plugin.type === this.selectedType)
    }
  },
  mounted() {
    this.initialize()
  },
  activated() {
    if (this.submitted) this.initialize()
  },
  methods: {
    async initialize() {
      this.loading = true
      this.formReady = false
      this.loadError = false
      this.submitted = false
      const route = this.$route
      try {
        const plugins = await this.$axios.get('/api/v1/tickets/ticket-types/')
        if (route !== this.$route) {
          this.submitted = true
          return
        }
        this.plugins = plugins.filter((plugin) => plugin.self_service)
        const requested = this.plugins.find((plugin) => plugin.type === route.query.type)
        if (route.query.form_id && !requested) {
          this.loadError = true
          return
        }
        this.selectedType = (
          requested ||
          this.plugins.find((plugin) => plugin.type === 'apply_asset') ||
          this.plugins[0]
        )?.type
        await this.configure()
      } catch {
        this.loadError = true
      } finally {
        this.loading = false
      }
    },
    typeLabel(plugin) {
      if (!plugin) return ''
      return getTicketTypeLabel({ value: plugin.type, label: plugin.label }, this.$t)
    },
    async configure() {
      this.formReady = false
      this.loadError = false
      this.sourceTicket = null
      this.prefillWarnings = false
      this.invalidWorkflow = false
      ++this.flowRequest
      this.accountStates = {}
      this.secretType = ''
      this.transferDirection = 'upload'
      this.transferUploading = false
      if (!this.selectedPlugin || this.selectedPlugin.custom_form || this.plugin.form) return
      let orgId =
        this.organizations.find((org) => org.id === this.currentOrg?.id)?.id ||
        this.organizations[0]?.id ||
        ''
      let prefill = null
      try {
        prefill = await this.getTicketPrefill(this.selectedType, orgId)
        if (prefill) {
          if (prefill.type !== this.selectedType) throw new Error('Ticket type mismatch')
          orgId = prefill.org_id
          this.sourceTicket = prefill.source_ticket || null
          this.invalidWorkflow = Boolean(prefill.warnings?.includes('workflow'))
          this.prefillWarnings = Boolean(prefill.warnings?.some((field) => field !== 'workflow'))
        }
      } catch {
        this.loadError = true
        return
      }
      this.selectedOrgId = orgId
      this.initial = { title: '', org_id: orgId, workflow_id: '', comment: '', attachments: [] }
      this.fieldsMeta = {
        title: { label: this.$t('Title'), required: true, type: 'input' },
        org_id: {
          label: this.$t('Organization'),
          component: Select2,
          required: true,
          el: {
            multiple: false,
            disabled: this.lockOrganization,
            options: this.organizations.map((org) => ({ value: org.id, label: org.name }))
          },
          on: {
            change: async ([value], updateForm) => {
              this.selectedOrgId = value
              this.invalidWorkflow = false
              this.prefillWarnings = false
              this.transferDirection = 'upload'
              this.transferUploading = false
              if (this.fieldsMeta.param_files) this.fieldsMeta.param_files.el.uploadedFiles = []
              for (const field of this.accountFields) this.loadAccountOptions(field, '', updateForm)
              const cleared = { workflow_id: '', attachments: [] }
              for (const field of this.selectedPlugin.fields) {
                cleared[`param_${field.name}`] = this.defaultValue(field)
              }
              this.secretType = cleared.param_secret_type
              updateForm(cleared)
              const flow = await this.loadFlows(value)
              if (flow !== undefined) updateForm({ workflow_id: flow?.id || '' })
            }
          }
        },
        workflow_id: {
          label: this.$t('TicketFlow'),
          component: TicketWorkflowSelect,
          required: true,
          rules: [Required],
          on: {
            retry: async (_, updateForm) => {
              const flow = await this.loadFlows(this.selectedOrgId)
              if (flow === undefined || this.fieldsMeta.workflow_id.el.failed) return
              updateForm({ workflow_id: this.selectWorkflow(flow) })
            }
          },
          el: { options: [], disabled: true, loading: false, failed: false }
        },
        comment: { label: this.$t('Comment'), type: 'input', el: { type: 'textarea', rows: 3 } },
        attachments: {
          label: this.$t('Attachments'),
          component: TicketAttachmentUpload,
          hidden: () => this.editingTemplate
        }
      }
      for (const field of this.selectedPlugin.fields) {
        const name = `param_${field.name}`
        this.initial[name] = this.defaultValue(field)
        const meta = {
          label: field.label,
          required: field.required,
          type: 'input',
          helpText: field.help_text,
          el: {},
          rules: field.required
            ? [
                {
                  ...(field.resource ||
                  ['choice', 'multiple_choice', 'boolean'].includes(field.type)
                    ? RequiredChange
                    : Required)
                }
              ]
            : []
        }
        if (field.resource === 'asset') {
          meta.component = Select2
          meta.el = {
            multiple: false,
            ajax: {
              url: '',
              transformOption: (asset) => ({
                value: asset.id,
                label: `${asset.name} (${asset.address})`
              })
            }
          }
          meta.on = {
            change: ([assetId], updateForm) =>
              Promise.all(
                this.accountFields
                  .filter((account) => account.depends_on === field.name)
                  .map((account) => this.loadAccountOptions(account, assetId, updateForm))
              )
          }
        } else if (field.resource === 'session') {
          meta.component = Select2
          meta.label = this.$t('Session')
          meta.helpText = this.$t('TicketSelectSessionHelp')
          meta.el = {
            multiple: false,
            placeholder: this.$t('TicketSelectSession'),
            ajax: {
              url: '',
              transformOption: (session) => ({
                value: session.id,
                label: [
                  session.asset,
                  session.account,
                  session.user,
                  toSafeLocalDateStr(session.date_start)
                ]
                  .filter(Boolean)
                  .join(' · ')
              })
            }
          }
        } else if (field.resource === 'account') {
          meta.component = Select2
          meta.helpText = ''
          this.accountStates[field.name] = { hint: '' }
          meta.helpTextFormatter = () => this.accountStates[field.name]?.hint || ''
          meta.el = {
            multiple: field.type === 'list',
            multipleLimit: field.max_length || 100,
            validateEvent: this.selectedType !== 'change_secret',
            placeholder: this.$t('TicketSelectAssetFirst'),
            options: [],
            disabled: true,
            noDataText: this.$t('TicketNoAssetAccounts')
          }
          meta.on = {
            change: ([value]) => {
              const state = this.accountStates[field.name]
              if (state.failed) state.selected = value
            },
            'visible-change': ([visible], updateForm) => {
              const state = this.accountStates[field.name]
              if (visible && state?.failed) {
                return this.loadAccountOptions(field, state.assetId, updateForm, state.selected)
              }
            }
          }
        } else if (this.selectedType === 'change_secret' && field.name === 'secret_type') {
          this.secretType = this.initial[name]
          meta.type = 'radio-group'
          meta.options = field.choices
          meta.on = {
            change: ([value], updateForm) => {
              this.secretType = value
              const account = this.accountFields[0]
              const { assetId } = this.accountStates[account.name]
              return this.loadAccountOptions(account, assetId, updateForm)
            }
          }
        } else if (['choice', 'multiple_choice'].includes(field.type)) {
          meta.component = field.tree ? BasicTree : Select2
          meta.el = field.tree
            ? { tree: field.tree }
            : { multiple: field.type === 'multiple_choice', options: field.choices }
        } else if (field.type === 'boolean') {
          meta.type = 'switch'
        } else if (field.type === 'integer') {
          meta.type = 'input-number'
          meta.el = { min: field.min, max: field.max, precision: 0 }
        } else if (field.type === 'datetime') {
          meta.type = 'date-picker'
          meta.el = { type: 'datetime', valueFormat: 'YYYY-MM-DDTHH:mm:ssZ' }
        } else if (field.type === 'list') {
          meta.el = { type: 'textarea', rows: 3 }
          meta.helpText = this.$t('TicketOneItemPerLine')
        }
        if (this.selectedPlugin.resource_adjustment) {
          if (field.name === 'resource_description') {
            meta.hidden = () => !this.resourceAvailability?.description_allowed
            meta.label = this.$t('TicketResourceDescription')
            meta.helpText = this.$t('TicketResourceDescriptionHelp')
            meta.el = { type: 'textarea', rows: 3, maxlength: 4096 }
            meta.rules = [Required]
          } else if (['asset', 'account'].includes(field.resource)) {
            meta.required = () => !this.resourceAvailability?.description_allowed
            meta.rules = [
              {
                trigger: 'change',
                validator: (rule, value, done) => {
                  const empty = !value || (Array.isArray(value) && !value.length)
                  done(
                    empty && !this.resourceAvailability?.description_allowed
                      ? new Error(this.$t('TicketRequiredResource'))
                      : undefined
                  )
                }
              }
            ]
          }
        }
        if (this.selectedType === 'file_transfer') {
          if (field.name === 'direction') {
            this.initial[name] = 'upload'
            meta.helpTextFormatter = () =>
              this.transferUploading ? this.$t('TicketTransferWaitDirection') : ''
            meta.on = {
              change: ([direction], updateForm) => {
                if (this.transferUploading) {
                  updateForm({ param_direction: this.transferDirection })
                  return
                }
                this.transferDirection = direction
              }
            }
          }
          if (['files', 'target_directory'].includes(field.name)) {
            meta.hidden = () => this.transferDirection !== 'upload'
          }
          if (field.name === 'paths') meta.hidden = () => this.transferDirection !== 'download'
          if (['files', 'target_directory', 'paths'].includes(field.name)) {
            meta.rules = [
              {
                validator: (_rule, value, done) => {
                  const required =
                    (field.name === 'paths') === (this.transferDirection === 'download')
                  const empty = !value || (Array.isArray(value) ? !value.length : !value.trim())
                  done(required && empty ? new Error(Required.message) : undefined)
                }
              }
            ]
          }
          if (field.name === 'files') {
            meta.component = TicketTransferFiles
            meta.helpText = this.editingTemplate ? this.$t('TicketTemplateFilesExcluded') : ''
            meta.el = { orgId: this.selectedOrgId, uploadedFiles: [] }
            meta.on = {
              'files-change': ([files]) => {
                this.fieldsMeta.param_files.el.uploadedFiles = files
              },
              busy: ([busy]) => {
                this.transferUploading = busy
                this.fieldsMeta.param_direction.el.disabled = busy
              }
            }
            this.initial[name] = []
          }
        }
        configurePluginField(this.selectedPlugin, field, meta, this.$t)
        if (
          this.selectedType === 'file_transfer' &&
          this.selectedPlugin.execution_mode === 'external' &&
          field.name === 'duration'
        ) {
          meta.helpText = ''
          meta.helpTextFormatter = () =>
            this.$t('TicketTransferExecutionNextStep', {
              action: this.$t(
                this.transferDirection === 'upload'
                  ? 'TicketTransferExecuteUpload'
                  : 'TicketTransferFetchFiles'
              )
            })
        }
        this.fieldsMeta[name] = meta
      }
      this.fields = [
        [this.$t('Basic'), ['title', 'org_id', 'workflow_id']],
        [this.$t('ApplyInfo'), this.selectedPlugin.fields.map((field) => `param_${field.name}`)],
        [this.$t('Other'), ['comment', 'attachments']]
      ]
      this.configureTemplateName()
      const flow = await this.loadFlows(orgId)
      if (flow === undefined) return
      this.initial.workflow_id = this.selectWorkflow(flow, prefill)
      if (prefill) {
        if (this.selectedType === 'change_secret' && 'secret_type' in prefill.request_data) {
          this.secretType = prefill.request_data.secret_type
          const options = this.fieldsMeta.param_secret_type?.options
          if (!options?.some((item) => item.value === this.secretType)) {
            this.loadError = true
            return
          }
        }
        Object.assign(this.initial, { title: prefill.title, comment: prefill.comment })
        for (const field of this.selectedPlugin.fields) {
          const value = prefill.request_data[field.name]
          if (value == null || ['files', 'attachments'].includes(field.name)) continue
          const name = `param_${field.name}`
          this.initial[name] = field.type === 'list' && !field.resource ? value.join('\n') : value
          if (prefill.resources?.[field.name]) {
            const el = this.fieldsMeta[name].el
            el.options = prefill.resources[field.name].map(el.ajax.transformOption)
          }
        }
        this.transferDirection = this.initial.param_direction || 'upload'
        for (const field of this.accountFields) {
          await this.loadAccountOptions(
            field,
            this.initial[`param_${field.depends_on}`],
            (patch) => Object.assign(this.initial, patch),
            this.initial[`param_${field.name}`]
          )
        }
      }
      this.formReady = true
    },
    defaultValue(field) {
      if (this.selectedType === 'file_transfer' && field.name === 'direction') return 'upload'
      if (field.name === 'files') return []
      if (field.default !== undefined) return field.default
      if (
        field.type === 'multiple_choice' ||
        (field.resource === 'account' && field.type === 'list')
      ) {
        return []
      }
      if (field.type === 'boolean') return false
      return field.type === 'integer' ? field.min : ''
    },
    async loadAccountOptions(field, assetId, updateForm, selected) {
      this.accountStates[field.name] = {
        assetId,
        selected: assetId && this.selectedOrgId ? selected : undefined,
        failed: false,
        hint: ''
      }
      const state = this.accountStates[field.name]
      const name = `param_${field.name}`
      const meta = this.fieldsMeta[name]
      if (state.selected === undefined) {
        updateForm({ [name]: this.defaultValue(field) })
      }
      meta.el.options = []
      meta.el.disabled = true
      meta.el.placeholder =
        assetId && this.selectedOrgId ? meta.label : this.$t('TicketSelectAssetFirst')
      if (!assetId || !this.selectedOrgId) {
        if (this.selectedPlugin.resource_adjustment) {
          await this.loadResourceAvailability(this.selectedType, this.selectedOrgId)
        }
        return
      }
      if (this.selectedPlugin.resource_adjustment) {
        ++this.availabilityRequest
        this.resourceAvailability = null
        this.availabilityLoading = true
      }
      state.hint = this.$t('Loading')
      try {
        const params = {
          org_id: this.selectedOrgId,
          field: field.name,
          [field.depends_on]: assetId
        }
        if (this.selectedType === 'change_secret') params.secret_type = this.secretType
        const accounts = await this.$axios.get(
          `/api/v1/tickets/ticket-types/${this.selectedType}/options/`,
          { params }
        )
        if (this.accountStates[field.name] !== state) return
        meta.el.options = accounts.map((username) => ({ value: username, label: username }))
        if (selected?.length) {
          const values = [selected].flat()
          const valid = values.filter((value) => accounts.includes(value))
          if (valid.length !== values.length) {
            if (this.savedForm) this.prefillWarnings = true
            updateForm({ [name]: Array.isArray(selected) ? valid : '' })
          }
        }
        state.selected = undefined
        state.hint = accounts.length ? '' : this.$t('TicketNoAssetAccounts')
        if (this.selectedPlugin.resource_adjustment) {
          await this.loadResourceAvailability(this.selectedType, this.selectedOrgId, {
            asset: assetId
          })
        }
      } catch {
        if (this.accountStates[field.name] !== state) return
        state.failed = true
        state.hint = this.$t('TicketAccountsLoadFailed')
        if (this.selectedPlugin.resource_adjustment) {
          this.availabilityFailed = true
          this.availabilityLoading = false
        }
      } finally {
        if (this.accountStates[field.name] === state) meta.el.disabled = false
      }
    },
    async loadFlows(orgId) {
      if (this.selectedType === 'file_transfer' && this.fieldsMeta.param_files) {
        this.fieldsMeta.param_files.el.orgId = orgId
      }
      const requestId = ++this.flowRequest
      const type = this.selectedType
      const workflowField = this.fieldsMeta.workflow_id
      Object.assign(workflowField.el, {
        options: [],
        disabled: true,
        loading: Boolean(orgId),
        failed: false
      })
      for (const field of this.selectedPlugin.fields) {
        if (field.resource === 'asset') {
          this.fieldsMeta[`param_${field.name}`].el.ajax.url =
            `/api/v1/tickets/apply-assets/suggestions/?oid=${orgId}&ticket_type=${type}`
        } else if (field.resource === 'session') {
          const meta = this.fieldsMeta[`param_${field.name}`]
          meta.el.disabled = !orgId
          meta.el.ajax.url = orgId
            ? `/api/v1/tickets/ticket-types/${type}/options/?org_id=${encodeURIComponent(orgId)}&field=${encodeURIComponent(field.name)}`
            : ''
        }
      }
      if (!orgId) return null
      if (this.selectedPlugin.resource_adjustment) {
        await this.loadResourceAvailability(type, orgId)
      }
      try {
        const flows = await this.$axios.get('/api/v1/tickets/workflows/options/', {
          params: { type, org_id: orgId },
          disableFlashErrorMsg: true
        })
        if (requestId !== this.flowRequest) return undefined
        workflowField.el.options = flows.map((flow) => ({ value: flow.id, label: flow.name }))
        if (this.savedForm?.workflow_id && this.savedForm.org_id === orgId) {
          this.invalidWorkflow = !flows.some((flow) => flow.id === this.savedForm.workflow_id)
        }
        workflowField.el.disabled = flows.length <= 1
        return flows[0] || null
      } catch {
        if (requestId !== this.flowRequest) return undefined
        workflowField.el.failed = true
        return null
      } finally {
        if (requestId === this.flowRequest) workflowField.el.loading = false
      }
    },
    cleanFormValue(value) {
      if (this.transferUploading) throw new Error(this.$t('TicketTransferWaitUpload'))
      if (this.selectedPlugin.resource_adjustment) this.validateAvailability()
      const payload = this.buildTicketPayload(value)
      if (this.sourceTicket) payload.source_ticket_id = this.sourceTicket.id
      return { ...payload, attachments: value.attachments || [] }
    },
    buildTicketPayload(value) {
      const payload = buildRequestPayload(this.selectedPlugin, value)
      if (this.selectedType === 'file_transfer') {
        const inactive =
          payload.request_data.direction === 'upload' ? ['paths'] : ['files', 'target_directory']
        for (const field of inactive) delete payload.request_data[field]
      }
      if (this.resourceAvailability?.description_allowed === false) {
        delete payload.request_data.resource_description
      }
      return payload
    },
    performSubmit({ attachments, ...payload }) {
      return this.submitTicket(payload, attachments).catch((error) => {
        const data = error.response?.data
        if (
          data?.request_data &&
          typeof data.request_data === 'object' &&
          !Array.isArray(data.request_data)
        ) {
          for (const [field, errors] of Object.entries(data.request_data)) {
            data[`param_${field}`] = errors
          }
          delete data.request_data
        }
        throw error
      })
    },
    hasUnsavedChanges() {
      return this.$refs.form?.hasUnsavedChanges?.() || false
    }
  }
}
</script>

<style scoped>
.ticket-form-notice {
  margin: 16px 0;
  color: var(--color-text-secondary);
}
</style>
