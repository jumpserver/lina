<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { markRaw } from 'vue'
import GenericCreateUpdatePage from '@/layout/components/GenericCreateUpdatePage/index.vue'
import JsonEditor from '@/components/Form/FormFields/JsonEditor.vue'
import { WEBHOOK_URL, testWebhook } from '@/api/webhooks'
import { encryptPassword } from '@/utils/secure'
import { BOT_FORMATS, CUSTOM_FORMAT, SIGNED_FORMATS, formatValue, subscriptionCodes } from './const'
import EventSelect from './fields/EventSelect.vue'
import HeadersInput from './fields/HeadersInput.vue'
import WriteOnlyInput from './fields/WriteOnlyInput.vue'

const SAMPLE_BODY_TEMPLATE = {
  event: '{{ type }}',
  title: '{{ type_label }}',
  occurred_at: '{{ occurred_at }}',
  organization: '{{ org.name }}',
  user: '{{ actor.name }}',
  data: '{{ data }}',
  url: '{{ detail_url }}'
}

// Write-only values are null while the saved value is kept.
function headersToObject(rows) {
  const headers = {}
  for (const row of rows || []) {
    const name = (row.name || '').trim()
    if (name) headers[name] = row.value || ''
  }
  return headers
}

export default {
  name: 'WebhookCreateUpdate',
  components: { GenericCreateUpdatePage },
  data() {
    const isBot = (form) => BOT_FORMATS.includes(formatValue(form.format))
    return {
      url: WEBHOOK_URL,
      hasDetailInMsg: false,
      hasSaveContinue: false,
      encryptedFields: ['secret'],
      createSuccessNextRoute: { name: 'Msg' },
      updateSuccessNextRoute: { name: 'Msg' },
      initial: {
        is_active: true,
        format: 'jumpserver',
        method: 'POST',
        url: '',
        headers: [],
        secret: '',
        events: [],
        include_details: false,
        body_template: SAMPLE_BODY_TEMPLATE
      },
      fields: [
        [this.$t('Basic'), ['name']],
        [
          this.$t('Webhooks.Request'),
          ['format', 'url', 'method', 'headers', 'secret', 'body_template']
        ],
        [this.$t('Webhooks.EventSubscriptions'), ['events', 'include_details']],
        [this.$t('Other'), ['is_active', 'comment']]
      ],
      fieldsMeta: {
        events: {
          component: markRaw(EventSelect),
          // The server allows an empty list for an inactive webhook and explains the rule.
          rules: []
        },
        format: {
          type: 'select'
        },
        url: {
          component: markRaw(WriteOnlyInput),
          required: true,
          helpText: this.$t('Webhooks.URLHelp'),
          el: {
            saved: '',
            placeholder: 'https://example.com/webhooks/jumpserver'
          },
          rules: [
            {
              required: true,
              trigger: 'blur',
              validator: (_rule, value, callback) => {
                // A saved URL is kept while the field stays untouched.
                if (value === null || (value && value.trim())) callback()
                else callback(new Error(this.$t('FieldRequiredError')))
              }
            }
          ]
        },
        method: {
          type: 'select',
          hidden: isBot
        },
        headers: {
          component: markRaw(HeadersInput),
          helpText: this.$t('Webhooks.HeadersHelp'),
          hidden: isBot,
          el: { savedNames: [] },
          rules: [
            {
              trigger: 'change',
              validator: (_rule, value, callback) => {
                // Updating replaces all headers, and saved names are pre-filled
                // without values. An empty value would silently blank a saved header.
                const missing = (value || []).some((row) => (row.name || '').trim() && !row.value)
                if (missing) callback(new Error(this.$t('FieldRequiredError')))
                else callback()
              }
            }
          ]
        },
        secret: {
          component: markRaw(WriteOnlyInput),
          helpTextAsTip: false,
          hidden: (form) => !SIGNED_FORMATS.includes(formatValue(form.format)),
          el: { password: true, saved: false }
        },
        body_template: {
          component: markRaw(JsonEditor),
          trim: false,
          helpText: this.$t('Webhooks.BodyTemplateHelp', {
            example: '{{ actor.name }}',
            fields:
              'id, type, type_label, occurred_at, org, actor, resource, source, data, detail_url'
          }),
          hidden: (form) => formatValue(form.format) !== CUSTOM_FORMAT
        },
        include_details: {
          helpTextAsTip: false
        },
        comment: {
          el: { type: 'textarea' }
        }
      },
      moreButtons: [
        {
          title: this.$t('Webhooks.TestSend'),
          loading: false,
          callback: (values) => this.sendTest(values)
        }
      ],
      afterGetFormValue: (values) => {
        this.objectId = values.id || ''
        if (!this.objectId) return values
        values.events = subscriptionCodes(values.events)
        // URL, headers and secret are write-only. Show what was saved and keep it
        // unless the user replaces it.
        this.fieldsMeta.url.el.saved = values.url_display || ''
        this.fieldsMeta.headers.el.savedNames = values.header_names || []
        this.fieldsMeta.secret.el.saved = Boolean(values.has_secret)
        values.url = values.url_display ? null : ''
        values.headers = values.header_names?.length ? null : []
        values.secret = values.has_secret ? null : ''
        return values
      },
      cleanFormValue: (values) => this.cleanValues(values)
    }
  },
  created() {
    // Kept off $data, which is bound to the form as attributes.
    this.objectId = ''
  },
  methods: {
    cleanValues(values) {
      const data = { ...values }
      for (const key of ['url_display', 'header_names', 'has_secret']) {
        delete data[key]
      }
      for (const key of ['url', 'secret']) {
        if (data[key] === null || data[key] === undefined) delete data[key]
      }
      if (data.headers === null || data.headers === undefined) {
        delete data.headers
      } else {
        data.headers = headersToObject(data.headers)
      }
      // Only custom JSON uses the template; leave a saved one untouched otherwise.
      if (formatValue(data.format) !== CUSTOM_FORMAT) {
        delete data.body_template
      }
      return data
    },
    async sendTest(values) {
      const button = this.moreButtons[0]
      if (button.loading) return
      const data = this.cleanValues(values)
      if (data.secret) data.secret = encryptPassword(data.secret)
      button.loading = true
      try {
        const result = await testWebhook(this.objectId, data)
        const status = result.status_code ?? '-'
        if (result.success) {
          this.$message.success(this.$t('Webhooks.TestSuccess', { status }))
        } else {
          this.$message.error(
            this.$t('Webhooks.TestFailed', { status, reason: result.reason || '-' })
          )
        }
      } finally {
        button.loading = false
      }
    }
  }
}
</script>
