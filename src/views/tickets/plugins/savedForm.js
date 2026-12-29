import { ticketSubmitData } from '../attachments.js'

const formsUrl = '/api/v1/tickets/ticket-forms/'

export default {
  data: () => ({
    savedForm: null,
    editingTemplate: false,
    newTemplateName: null,
    savingKind: '',
    transferUploading: false,
    submittingTicket: false,
    submitted: false
  }),
  computed: {
    lockOrganization() {
      return this.editingTemplate || this.savedForm?.kind === 'draft'
    },
    templateNameRules() {
      return [
        {
          required: true,
          whitespace: true,
          max: 256,
          message: this.$t('TicketTemplateNameRequired'),
          trigger: ['blur', 'change']
        }
      ]
    },
    ticketFormButtons() {
      const disabled = Boolean(
        this.submittingTicket || this.submitted || this.savingKind || this.transferUploading
      )
      const buttons = []
      if (!this.editingTemplate) {
        buttons.push({
          title: this.$t('TicketSaveDraft'),
          disabled,
          loading: this.savingKind === 'draft',
          callback: (values) => this.saveTicketForm('draft', values)
        })
      }
      buttons.push(
        {
          title: this.$t(this.editingTemplate ? 'TicketSaveTemplate' : 'TicketSaveAsTemplate'),
          type: this.editingTemplate ? 'primary' : 'default',
          disabled,
          loading: this.savingKind === 'template',
          callback: (values, form) => this.saveTicketForm('template', values, form)
        },
        {
          title: this.$t('Cancel'),
          disabled,
          callback: () => this.leaveTicketForm()
        }
      )
      return buttons
    }
  },
  deactivated() {
    this.newTemplateName = null
    // Keep-alive already separates form_id and edit_template. Refresh the same
    // record on a subsequent visit after it has been updated or removed.
    if (this.loadError || (this.savedForm && !this.hasUnsavedChanges())) this.submitted = true
  },
  methods: {
    async getTicketPrefill(type, orgId) {
      this.savedForm = null
      this.editingTemplate = false
      this.submitted = false
      const query = this.$route?.query || {}
      const params = { oid: query.oid || orgId }
      if (query.form_id) {
        const record = await this.$axios.get(`${formsUrl}${encodeURIComponent(query.form_id)}/`, {
          params,
          disableFlashErrorMsg: true
        })
        const editing = query.edit_template === '1'
        if (
          record.type !== type ||
          (editing && record.kind !== 'template') ||
          !['draft', 'template'].includes(record.kind)
        ) {
          throw new Error('Ticket form mismatch')
        }
        const { id, kind, name, org_id, workflow_id, date_updated } = record
        this.savedForm = { id, kind, name, org_id, workflow_id, date_updated }
        this.editingTemplate = editing
        return record
      }
      if (!query.source_ticket) return null
      return this.$axios.get(
        `/api/v1/tickets/tickets/${encodeURIComponent(query.source_ticket)}/actions/reapply/`,
        { params }
      )
    },
    selectWorkflow(flow, prefill = this.savedForm) {
      const field = this.fieldsMeta.workflow_id.el
      if (prefill?.org_id === this.selectedOrgId) {
        if (this.savedForm && field.failed) return prefill.workflow_id || ''
        if (field.options.some((option) => option.value === prefill.workflow_id)) {
          return prefill.workflow_id
        }
        if (this.savedForm) {
          // Even a single replacement workflow needs an explicit selection.
          field.disabled = !field.options.length
          return ''
        }
      }
      return flow?.id || ''
    },
    configureTemplateName() {
      const basic = this.fields[0][1].filter((key) => key !== 'template_name')
      if (this.editingTemplate) {
        basic.unshift('template_name')
        this.initial.template_name = this.savedForm.name
        this.fieldsMeta.template_name = {
          type: 'input',
          label: this.$t('TicketTemplateName'),
          required: true,
          el: { maxlength: 256 },
          rules: this.templateNameRules
        }
      }
      this.fields[0][1] = basic
    },
    goBackFromTicket() {
      if (this.$router.options.history.state?.back) return this.$router.back()
      return this.$router.replace({ name: 'MyTicketList' })
    },
    leaveTicketForm() {
      this.submitted = true
      return this.$router.push({ name: 'MyTicketList' })
    },
    hasTicketFiles(values) {
      return Boolean(
        values.param_files?.length || values.attachments?.length || values.param_attachments?.length
      )
    },
    saveNewTemplate(name, getValues) {
      if (this.newTemplateName === null || !name.trim() || name.length > 256) return
      return this.saveTicketForm('template', { ...getValues(), template_name: name })
    },
    async saveTicketForm(kind, values, form) {
      if (this.submitted || this.savingKind || this.submittingTicket || this.transferUploading) {
        return
      }
      if (!values.org_id) {
        this.$message.warning(this.$t('TicketFormSelectOrg'))
        return
      }
      const isDraft = kind === 'draft'
      const updating = isDraft ? this.savedForm?.kind === 'draft' : this.editingTemplate
      if (!isDraft && !updating && this.newTemplateName === null) {
        this.newTemplateName = values.title || ''
        return
      }
      if (this.editingTemplate && !(await form.validateField('template_name', () => {}))) {
        form.scrollToField('template_name')
        return
      }
      this.savingKind = kind
      try {
        if (isDraft && this.hasTicketFiles(values)) {
          const confirmed = await this.$confirm(
            this.$t('TicketFormFilesExcluded'),
            this.$t('Confirm'),
            { type: 'warning' }
          ).catch(() => false)
          if (!confirmed) return
        }
        const payload = this.buildTicketPayload(values)
        delete payload.request_data.files
        delete payload.request_data.attachments
        payload.kind = kind
        payload.title = payload.title || ''
        payload.comment = payload.comment || ''
        payload.workflow_id = payload.workflow_id || null
        if (!isDraft) payload.name = values.template_name.trim()
        if (isDraft && this.sourceTicket) payload.source_ticket_id = this.sourceTicket.id
        const config = { params: { oid: payload.org_id } }
        if (updating) {
          payload.date_updated = this.savedForm.date_updated
          await this.$axios.put(`${formsUrl}${this.savedForm.id}/`, payload, config)
        } else {
          await this.$axios.post(formsUrl, payload, config)
        }
        this.newTemplateName = null
        const message = isDraft
          ? this.$t('TicketDraftSaved', {
              menu: `${this.$t('RequestTickets')} → ${this.$t('TicketDrafts')}`
            })
          : this.$t('TicketTemplateSaved')
        this.$message.success(message)
        if (isDraft || updating) await this.leaveTicketForm()
      } catch (error) {
        // API responses are already shown by the request interceptor.
        if (!error.response) this.$message.error(error.message)
      } finally {
        this.savingKind = ''
      }
    },
    async submitTicket(payload, attachments) {
      if (
        this.editingTemplate ||
        this.newTemplateName !== null ||
        this.savingKind ||
        this.submittingTicket ||
        this.submitted
      ) {
        throw new Error('Ticket submission unavailable')
      }
      if (this.savedForm?.kind === 'draft') {
        payload.draft_id = this.savedForm.id
        payload.draft_updated_at = this.savedForm.date_updated
      }
      this.submittingTicket = true
      try {
        const ticket = await this.$axios.post(
          '/api/v1/tickets/tickets/open/',
          ticketSubmitData(payload, attachments)
        )
        this.submitted = true
        return ticket
      } finally {
        this.submittingTicket = false
      }
    }
  }
}
