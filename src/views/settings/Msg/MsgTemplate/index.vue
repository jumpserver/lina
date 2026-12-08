<template>
  <SettingsFormPanel
    class="notification-templates-panel"
    :surface="false"
    alignment="start"
    max-width="100%"
  >
    <div
      class="notification-templates settings-data-form"
      :class="{ 'settings-data-form--pointer': pointerInteraction }"
    >
      <SettingsCatalog
        v-model:query="query"
        :groups="templateGroups"
        actions-position="start"
        :search-width="280"
        search-shortcut
        show-shortcut-hint
        show-search-icon
        toolbar-divider
        toolbar-full-width
        grouped
        :searchable="canManage"
        equal-height
        :search-placeholder="$t('NotificationTemplates.SearchPlaceholder')"
        :loading="loading"
        :loading-text="$t('Loading')"
        :error="requestError"
        :retry-label="$t('Retry')"
        :empty="!filteredTemplates.length"
        :empty-text="
          canManage
            ? $t(
                templates.length ? 'NotificationTemplates.NoMatches' : 'NotificationTemplates.Empty'
              )
            : ''
        "
        @retry="fetchTemplates"
      >
        <template #heading-actions>
          <el-button
            class="notification-templates__general-action"
            :disabled="!canEditEmail"
            @click="generalVisible = true"
          >
            <el-icon aria-hidden="true"><Setting /></el-icon>
            <span>{{ $t('EmailSettings.General') }}</span>
          </el-button>
        </template>
        <template #item="{ item }">
          <SettingsCatalogCard
            clickable
            :title="item.title"
            field-label-title
            :description="item.description"
            :action-label="$t('Config')"
            :heading-level="5"
            :status-label="item.statusLabel"
            :status-tone="item.customized ? 'primary' : 'neutral'"
            :disabled="!canManage"
            :selected="selectedTemplate?.template_name === item.id"
            @manage="openTemplate(item.template)"
          >
            <template #icon>
              <el-icon
                class="notification-templates__icon"
                :class="`notification-templates__icon--${item.category.toLowerCase()}`"
              >
                <component :is="item.icon" />
              </el-icon>
            </template>
          </SettingsCatalogCard>
        </template>
      </SettingsCatalog>
      <SettingsFormDialog
        v-if="config"
        v-model:visible="generalVisible"
        :form-config="config"
        :disabled="!canEditEmail"
        :title="$t('EmailSettings.General')"
        width="560px"
      />
      <TemplateEditorDrawer
        v-if="selectedTemplate"
        :visible="editorVisible"
        :template="selectedTemplate"
        :title="templateLabel(selectedTemplate)"
        :disabled="!canManage"
        @update:visible="editorVisible = $event"
        @saved="acceptTemplate"
      />
    </div>
  </SettingsFormPanel>
</template>

<script>
import { markRaw } from 'vue'
import {
  SettingsCatalog,
  SettingsCatalogCard,
  SettingsFormDialog,
  SettingsFormPanel,
  SettingsInput
} from '@/components/Settings'
import inputModality from '@/components/Settings/inputModality'
import { textField } from '../Email/config'
import TemplateEditorDrawer from './TemplateEditorDrawer.vue'
import {
  USER_CREATED_TEMPLATE,
  templateGroup,
  templateDescriptionKey,
  errorText
} from './templateState'

const prefixSettings = (values) => ({ EMAIL_SUBJECT_PREFIX: values.EMAIL_SUBJECT_PREFIX ?? '' })

export default {
  name: 'MsgTemplate',
  components: {
    SettingsCatalog,
    SettingsCatalogCard,
    SettingsFormDialog,
    SettingsFormPanel,
    TemplateEditorDrawer
  },
  mixins: [inputModality],
  data() {
    return {
      templates: [],
      config: null,
      loading: false,
      loaded: false,
      query: '',
      requestError: '',
      selectedTemplate: null,
      editorVisible: false,
      generalVisible: false,
      requestVersion: 0
    }
  },
  computed: {
    retainedTemplate() {
      return this.editorVisible ? null : this.selectedTemplate
    },
    canEditEmail() {
      return this.$hasPerm('settings.change_email')
    },
    canManage() {
      return !!(
        this.$hasPerm('settings.change_email') &&
        this.$store.getters.hasValidLicense &&
        this.$store.getters.currentUserIsSuperAdmin
      )
    },
    templateItems() {
      const icons = { User: 'User', Security: 'Lock', Session: 'Monitor', Other: 'Document' }
      return this.templates.map((template) => {
        const category = templateGroup(template.template_name)
        const customized = template.is_customized ?? template.source === 'data'
        return {
          id: template.template_name,
          template,
          title: this.templateLabel(template),
          description: this.$t(templateDescriptionKey(template.template_name)),
          category,
          customized,
          statusLabel: this.$t(
            customized
              ? 'NotificationTemplates.CustomStatus'
              : 'NotificationTemplates.DefaultStatus'
          ),
          icon: icons[category]
        }
      })
    },
    filteredTemplates() {
      const query = this.query.trim().normalize('NFKC').toLocaleLowerCase()
      return this.templateItems.filter((item) =>
        `${item.title} ${item.description}`.normalize('NFKC').toLocaleLowerCase().includes(query)
      )
    },
    templateGroups() {
      return ['User', 'Security', 'Session', 'Other']
        .map((id) => {
          const items = this.filteredTemplates.filter((item) => item.category === id)
          return {
            id,
            label: this.$t(`NotificationTemplates.${id}Group`),
            count: items.length,
            items
          }
        })
        .filter((group) => group.items.length > 0)
    }
  },
  watch: {
    retainedTemplate(template, previous, onCleanup) {
      if (!template) return
      const dismiss = ({ target }) => {
        if (this.$el.contains(target) && target.closest?.('.settings-catalog-card--clickable')) {
          return
        }
        this.selectedTemplate = null
      }
      // Capture the next outside click before its target handles it. The click
      // that closed the drawer has already passed this phase.
      document.addEventListener('click', dismiss, true)
      onCleanup(() => document.removeEventListener('click', dismiss, true))
    },
    canEditEmail(allowed) {
      if (!allowed) this.generalVisible = false
    },
    canManage(allowed) {
      // Template access is independent of the ordinary email-prefix setting.
      // Invalidate stale reads without remounting or losing that field's draft.
      this.releaseTemplates()
      this.templates = []
      this.query = ''
      this.requestError = ''
      this.loaded = false
      if (allowed) this.fetchTemplates()
    }
  },
  mounted() {
    this.config = this.createConfig()
    this.fetchTemplates()
  },
  activated() {
    if (!this.loaded && !this.loading) this.fetchTemplates()
  },
  deactivated() {
    this.release()
  },
  beforeUnmount() {
    this.release()
  },
  methods: {
    templateLabel(item) {
      const labels = {
        [USER_CREATED_TEMPLATE]: 'NotificationTemplates.Created',
        'users/_msg_account_expire_reminder.html': 'NotificationTemplates.UserExpiring'
      }
      return labels[item.template_name]
        ? this.$t(labels[item.template_name])
        : item.label || item.subject || item.template_name
    },
    async fetchTemplates() {
      if (this.loading) return
      if (!this.canManage) {
        return
      }
      const version = ++this.requestVersion
      this.loading = true
      this.requestError = ''
      try {
        const templates = await this.$axios.get('/api/v1/notifications/templates/', {
          disableFlashErrorMsg: true
        })
        if (version !== this.requestVersion) return
        // Template identity never depends on a user-written email subject.
        this.templates = [...templates].sort(
          (left, right) =>
            Number(right.template_name === USER_CREATED_TEMPLATE) -
            Number(left.template_name === USER_CREATED_TEMPLATE)
        )
        this.loaded = true
      } catch (error) {
        if (version === this.requestVersion) {
          this.requestError = errorText(error, this.$t('NotificationTemplates.LoadFailed'))
        }
      } finally {
        if (version === this.requestVersion) this.loading = false
      }
    },
    createConfig() {
      const fieldsMeta = {
        EMAIL_SUBJECT_PREFIX: textField(this.$t, this.$t('EmailSettings.SubjectPrefix'), 1024, {
          component: markRaw(SettingsInput),
          trim: false,
          helpText: this.$t('EmailSettings.SubjectPrefixHelp'),
          helpTextAsTip: false,
          helpTextAsPlaceholder: false,
          collapsibleHelp: false,
          attrs: { class: 'settings-row--wide' },
          el: { style: { width: '100%' } }
        })
      }
      return {
        url: '/api/v1/settings/setting/?category=email',
        mutedControls: false,
        columnCount: 1,
        fields: ['EMAIL_SUBJECT_PREFIX'],
        fieldsMeta,
        remoteFieldsMeta: {},
        afterGetFormValue: prefixSettings,
        cleanFormValue: prefixSettings,
        async performSubmit(changes) {
          const response = await this.$axios.patch(this.iUrl, prefixSettings(changes))
          return prefixSettings(response)
        }
      }
    },
    openTemplate(item) {
      if (!this.canManage || this.editorVisible) return
      this.selectedTemplate = item
      this.editorVisible = true
    },
    acceptTemplate(saved) {
      const index = this.templates.findIndex((item) => item.template_name === saved.template_name)
      if (index !== -1) this.templates.splice(index, 1, { ...this.templates[index], ...saved })
    },
    releaseTemplates() {
      this.requestVersion++
      this.loading = false
      this.editorVisible = false
      this.selectedTemplate = null
    },
    release() {
      this.releaseTemplates()
      this.generalVisible = false
    }
  }
}
</script>

<style scoped>
.notification-templates-panel {
  padding-top: 12px;
}

.notification-templates {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.notification-templates__general-action {
  --settings-action-font-weight: 400;
  --el-button-bg-color: var(--el-bg-color, #fff);
  --el-button-text-color: var(--el-text-color-regular);
  padding: 6px 10px;
  border-radius: var(--list-corner-radius, 4px);
  font-size: 12px;
}

.notification-templates__icon :deep(svg) {
  stroke: currentColor;
  stroke-width: 24px;
  stroke-linejoin: round;
}

.notification-templates__icon--user {
  color: #4f7fd2;
}

.notification-templates__icon--security {
  color: #b88732;
}

.notification-templates__icon--session {
  color: #8b6dc4;
}
</style>
