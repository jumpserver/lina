<template>
  <IBox
    class="subscription-page settings-data-form"
    :class="{ 'settings-data-form--pointer': pointerInteraction }"
    :aria-busy="loading"
  >
    <div v-if="loading" class="subscription-state" role="status">{{ $t('Loading') }}</div>
    <div v-else-if="loadError" class="subscription-state" role="alert">
      <span>{{ loadError }}</span>
      <el-button size="small" @click="load">{{ $t('Retry') }}</el-button>
    </div>
    <div v-else-if="!categories.length" class="subscription-state" role="status">
      {{ $t('SubscriptionSettings.Empty') }}
    </div>
    <template v-else>
      <section
        v-for="category in categories"
        :key="category.category"
        class="subscription-group"
        :aria-labelledby="tableId + '-heading-' + category.category"
      >
        <h3 :id="tableId + '-heading-' + category.category">
          <button
            type="button"
            class="subscription-group__toggle"
            :aria-expanded="!collapsed[category.category]"
            :aria-controls="tableId + '-' + category.category"
            @click="collapsed[category.category] = !collapsed[category.category]"
          >
            {{ category.category_label }}
            <SettingsExpandIcon :expanded="!collapsed[category.category]" />
          </button>
        </h3>
        <div v-show="!collapsed[category.category]" :id="tableId + '-' + category.category">
          <table
            class="subscription-table"
            :aria-labelledby="tableId + '-heading-' + category.category"
          >
            <colgroup>
              <col class="subscription-table__event" />
              <col class="subscription-table__recipients" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{{ $t('SubscriptionSettings.Event') }}</th>
                <th scope="col">{{ $t('Recipients') }}</th>
                <th scope="col">{{ $t('SubscriptionSettings.DeliveryChannels') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="rule in category.children"
                :key="rule.message_type"
                class="subscription-rule"
                :data-message-type="rule.message_type"
              >
                <th scope="row">{{ rule.message_type_label }}</th>
                <td class="subscription-rule__count">
                  <button
                    type="button"
                    class="subscription-rule__count-link"
                    :disabled="rule.savingUsers"
                    :aria-label="recipientTitle(rule) + ' (' + rule.receivers.length + ')'"
                    @click="editing = rule"
                  >
                    {{ rule.receivers.length }}
                  </button>
                </td>
                <td class="subscription-rule__delivery-cell">
                  <SubscriptionChannels
                    :channels="channels"
                    :selected="rule.receive_backends"
                    :saving="!!rule.channelsRequest || rule.savingUsers"
                    :label="
                      rule.message_type_label + ' · ' + $t('SubscriptionSettings.DeliveryChannels')
                    "
                    @change="saveChannels(rule, $event)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </IBox>
  <SelectDialog
    v-if="editing"
    :key="editing.message_type"
    :visible="true"
    :title="recipientTitle(editing)"
    :selected-users="editing.users"
    :recipients="editing.receivers"
    :group-count="editing.groups.length"
    :saving="editing.savingUsers"
    @update:visible="closeEditor"
    @submit="saveRecipients"
  />
</template>

<script>
import { useId } from 'vue'
import IBox from '@/components/Common/IBox/index.vue'
import { SettingsExpandIcon } from '@/components/Settings'
import inputModality from '@/components/Settings/inputModality'
import '@/components/Settings/controlStyles.scss'
import { normalizeResourceValue } from '@/components/Form/FormFields/resourceSelectSummary'
import { getErrorResponseMsg } from '@/utils/common'
import SelectDialog from './SelectDialog.vue'
import SubscriptionChannels from './SubscriptionChannels.vue'

const subscriptionsUrl = '/api/v1/notifications/system-msg-subscription/'

function uniqueRecipients(receivers) {
  // Users subscribed directly and through a group may appear more than once.
  return [...new Map(receivers.map((person) => [person.id, person])).values()]
}

export default {
  name: 'MessageSubscriptions',
  components: { IBox, SettingsExpandIcon, SelectDialog, SubscriptionChannels },
  mixins: [inputModality],
  setup() {
    return { tableId: useId() }
  },
  data() {
    return {
      categories: [],
      collapsed: {},
      backends: [],
      editing: null,
      loading: false,
      loadError: '',
      loadVersion: 0
    }
  },
  computed: {
    channels() {
      const channels = [{ name: 'site_msg', name_display: this.$t('SubscriptionSettings.Inbox') }]
      if (this.backends.some(({ name }) => name === 'email')) {
        channels.push({ name: 'email', name_display: this.$t('Email') })
      }
      return channels.concat(
        this.backends.filter(({ name }) => name !== 'site_msg' && name !== 'email')
      )
    }
  },
  mounted() {
    this.load()
  },
  deactivated() {
    this.editing = null
  },
  beforeUnmount() {
    this.loadVersion++
  },
  methods: {
    async load() {
      const version = ++this.loadVersion
      this.loading = true
      this.loadError = ''
      const options = { disableFlashErrorMsg: true }
      try {
        const [backends, categories] = await Promise.all([
          this.$axios.get('/api/v1/notifications/backends/', options),
          this.$axios.get(subscriptionsUrl, options)
        ])
        if (version !== this.loadVersion) return
        this.backends = backends.filter((backend) => backend.name)
        this.categories = categories
          .filter((category) => category.children.length)
          .map((category) => ({
            ...category,
            children: category.children.map((rule) => ({
              ...rule,
              receivers: uniqueRecipients(rule.receivers),
              savingUsers: false,
              channelsRequest: null
            }))
          }))
      } catch (error) {
        if (version === this.loadVersion) {
          this.loadError = getErrorResponseMsg(error) || this.$t('SubscriptionSettings.LoadFailed')
        }
      } finally {
        if (version === this.loadVersion) this.loading = false
      }
    },
    recipientTitle(rule) {
      return this.$t('SubscriptionSettings.ManageRecipients', { message: rule.message_type_label })
    },
    closeEditor(visible) {
      if (!visible && !this.editing?.savingUsers) this.editing = null
    },
    async saveChannels(rule, selection) {
      if (rule.channelsRequest || rule.savingUsers) return
      const previous = rule.receive_backends
      const editable = new Set(this.channels.map(({ name }) => name))
      editable.delete('site_msg')
      // Keep implicit inbox delivery and saved channels that are currently unavailable.
      const next = [
        ...previous.filter((name) => !editable.has(name) || selection.includes(name)),
        ...selection.filter((name) => editable.has(name) && !previous.includes(name))
      ]
      rule.receive_backends = next
      rule.channelsRequest = this.saveRule(rule, 'receive_backends', next)
      if (!(await rule.channelsRequest)) rule.receive_backends = previous
      rule.channelsRequest = null
    },
    async saveRecipients(ids) {
      const rule = this.editing
      if (!rule || rule.savingUsers) return
      const previous = new Set(normalizeResourceValue(rule.users, 'id'))
      if (ids.length === previous.size && ids.every((id) => previous.has(id))) {
        this.editing = null
        return
      }
      rule.savingUsers = true
      // Clicking the count can dismiss a channel menu and start its PATCH on the same row.
      if (rule.channelsRequest) await rule.channelsRequest
      if ((await this.saveRule(rule, 'users', ids)) && this.editing === rule) this.editing = null
      rule.savingUsers = false
    },
    async saveRule(rule, field, value) {
      try {
        const updated = await this.$axios.patch(
          subscriptionsUrl + encodeURIComponent(rule.message_type) + '/',
          { [field]: value },
          { disableFlashErrorMsg: true }
        )
        rule[field] = updated[field]
        rule.receivers = uniqueRecipients(updated.receivers)
        this.$message.success(this.$t('UpdateSuccessMsg'))
        return true
      } catch (error) {
        this.$message.error(getErrorResponseMsg(error) || this.$t('UpdateErrorMsg'))
        return false
      }
    }
  }
}
</script>

<style scoped lang="scss">
.subscription-page {
  min-width: 0;
  border-radius: var(--list-corner-radius, 4px);
}

.subscription-state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 28px 12px;
  color: var(--color-text-secondary);
}

.subscription-table {
  --subscription-cell-padding: 12px;
  --subscription-control-height: 30px;
  --subscription-value-size: 14px;
  --subscription-value-color: var(--color-text-primary);
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.5;

  th,
  td {
    padding: 6px var(--subscription-cell-padding);
    border-bottom: 1px solid var(--el-border-color-lighter);
    text-align: start;
    vertical-align: middle;
    overflow-wrap: anywhere;
  }

  tr > :first-child {
    padding-inline-start: 24px;
  }

  .subscription-rule__count {
    padding-inline: 0;
  }

  thead th {
    padding-block: 8px;
    border-top: 1px solid var(--el-border-color-lighter);
    color: var(--color-text-secondary);
    font-weight: 400;
  }

  tbody {
    color: var(--subscription-value-color);
    font-size: var(--subscription-value-size);
  }

  tbody th {
    font-weight: 400;
  }

  tbody tr:hover {
    background: var(--el-fill-color-lighter);
  }
}

.subscription-table__event {
  width: calc(100% / 3);
}

.subscription-table__recipients {
  width: calc(100% * 2 / 9);
}

.subscription-group + .subscription-group {
  margin-block-start: 24px;
}

.subscription-group h3 {
  margin: 0 0 8px;
  color: var(--color-text-primary);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
}

.subscription-group__toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 5px 3px 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;

  &::before {
    flex: 0 0 3px;
    height: 1em;
    border-radius: 2px;
    background: var(--el-color-primary);
    content: '';
  }

  &:hover {
    background: var(--el-fill-color-light);
  }
}

@media (hover: hover) {
  .subscription-group__toggle[aria-expanded='true']:not(:hover):not(:focus-visible) .el-icon {
    opacity: 0;
  }

  .subscription-rule__delivery-cell:not(:hover) :deep(.el-select__caret) {
    opacity: 0;
  }

  .subscription-page:not(.settings-data-form--pointer)
    .subscription-rule__delivery-cell:focus-within
    :deep(.el-select__caret) {
    opacity: 1;
  }
}

.subscription-rule__count-link {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  height: var(--subscription-control-height);
  padding: 0 var(--subscription-cell-padding);
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--color-link, #1c84c5);
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: start;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  cursor: pointer;

  &:enabled:hover {
    background: var(--el-bg-color);
    box-shadow: inset 0 0 0 1px var(--el-border-color);
  }

  &:disabled {
    cursor: default;
  }
}

@media (max-width: 600px) {
  .subscription-page :deep(.el-card__body) {
    padding: 12px;
  }

  .subscription-table tr > :first-child {
    padding-inline-start: 12px;
  }

  .subscription-table {
    --subscription-cell-padding: 5px;
  }
}
</style>
