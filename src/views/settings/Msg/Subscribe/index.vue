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
        <h3 :id="tableId + '-heading-' + category.category" class="settings-section-heading">
          <SettingsSectionToggle
            marked
            class="subscription-group__toggle"
            :expanded="!collapsed[category.category]"
            :aria-controls="tableId + '-' + category.category"
            @toggle="collapsed[category.category] = !collapsed[category.category]"
          >
            {{ categoryTitles[category.category] || category.category_label }}
          </SettingsSectionToggle>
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
                <th scope="row">
                  <el-tooltip
                    v-if="events[rule.message_type]"
                    :content="events[rule.message_type].description"
                    :trigger="['hover', 'focus']"
                    :show-after="200"
                    :popper-style="{
                      maxWidth: 'min(320px, calc(100vw - 32px))',
                      overflowWrap: 'anywhere'
                    }"
                    placement="top-start"
                    effect="light"
                  >
                    <span class="subscription-rule__event-name" tabindex="0">{{
                      eventName(rule)
                    }}</span>
                  </el-tooltip>
                  <template v-else>{{ eventName(rule) }}</template>
                </th>
                <td class="subscription-rule__count">
                  <SelectDialog
                    :title="recipientTitle(rule)"
                    :selected-users="rule.users"
                    :recipients="rule.receivers"
                    :group-count="rule.groups.length"
                    :saving="rule.savingUsers"
                    :before-confirm="(ids) => saveRecipients(rule, ids)"
                  >
                    <template #trigger="{ open }">
                      <button
                        type="button"
                        class="subscription-rule__count-link"
                        :disabled="rule.savingUsers"
                        :aria-label="recipientTitle(rule) + ' (' + rule.receivers.length + ')'"
                        @click="open"
                      >
                        {{ rule.receivers.length }}
                      </button>
                    </template>
                  </SelectDialog>
                </td>
                <td class="subscription-rule__delivery-cell">
                  <SubscriptionChannels
                    :channels="channels"
                    :selected="rule.receive_backends"
                    :saving="!!rule.channelsRequest || rule.savingUsers"
                    :label="eventName(rule) + ' · ' + $t('SubscriptionSettings.DeliveryChannels')"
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
</template>

<script>
import { useId } from 'vue'
import IBox from '@/components/Common/IBox/index.vue'
import SettingsSectionToggle from '@/components/Settings/SettingsSectionToggle.vue'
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
  components: { IBox, SettingsSectionToggle, SelectDialog, SubscriptionChannels },
  mixins: [inputModality],
  setup() {
    return { tableId: useId() }
  },
  data() {
    return {
      categories: [],
      collapsed: {},
      backends: [],
      loading: false,
      loadError: '',
      loadVersion: 0
    }
  },
  computed: {
    categoryTitles() {
      return {
        terminal: this.$t('SubscriptionSettings.AssetSessions'),
        Workbench: this.$t('JobCenter'),
        storage: this.$t('SubscriptionSettings.CommandReplayStorage'),
        Authentication: this.$t('SubscriptionSettings.LoginSecurity'),
        Components: this.$t('SubscriptionSettings.ComponentMonitoring')
      }
    },
    // The session and job events share the same server label but have different triggers.
    events() {
      return {
        CommandAlertMessage: {
          name: this.$t('SubscriptionSettings.SessionCommandRejected'),
          description: this.$t('SubscriptionSettings.SessionCommandRejectedHelp')
        },
        CommandExecutionAlert: {
          name: this.$t('SubscriptionSettings.JobCommandBlocked'),
          description: this.$t('SubscriptionSettings.JobCommandBlockedHelp')
        },
        StorageConnectivityMessage: {
          name: this.$t('SubscriptionSettings.StorageCheckFailed'),
          description: this.$t('SubscriptionSettings.StorageCheckFailedHelp')
        },
        LoginBlockedMessage: {
          name: this.$t('SubscriptionSettings.LoginLockout'),
          description: this.$t('SubscriptionSettings.LoginLockoutHelp')
        },
        ServerPerformanceMessage: {
          name: this.$t('SubscriptionSettings.ComponentHealthAlert'),
          description: this.$t('SubscriptionSettings.ComponentHealthAlertHelp')
        }
      }
    },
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
    eventName(rule) {
      return this.events[rule.message_type]?.name || rule.message_type_label
    },
    recipientTitle(rule) {
      return this.$t('SubscriptionSettings.ManageRecipients', { message: this.eventName(rule) })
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
    async saveRecipients(rule, ids) {
      if (rule.savingUsers) return false
      const previous = new Set(normalizeResourceValue(rule.users, 'id'))
      if (ids.length === previous.size && ids.every((id) => previous.has(id))) {
        return true
      }
      rule.savingUsers = true
      // Clicking the count can dismiss a channel menu and start its PATCH on the same row.
      try {
        if (rule.channelsRequest) await rule.channelsRequest
        return await this.saveRule(rule, 'users', ids)
      } finally {
        rule.savingUsers = false
      }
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
  overflow: clip;
  border-radius: var(--list-corner-radius, 4px);

  :deep(.el-card__body) {
    overflow: visible;
  }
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
  --subscription-value-size: 13px;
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
    text-wrap: balance;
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
  margin: -6px 0 2px;
  color: var(--color-text-primary);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
}

.subscription-group__toggle {
  gap: 7px;
}

@media (hover: hover) {
  .subscription-rule__delivery-cell:not(:hover) :deep(.el-select__caret) {
    opacity: 0;
  }

  .subscription-page:not(.settings-data-form--pointer)
    .subscription-rule__delivery-cell:focus-within
    :deep(.el-select__caret) {
    opacity: 1;
  }
}

.subscription-rule__event-name {
  cursor: default;
  text-decoration: underline dotted var(--el-text-color-placeholder);
  text-underline-offset: 3px;

  &:is(:hover, :focus-visible) {
    text-decoration-color: currentColor;
  }
}

.subscription-rule__count-link {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  max-width: 125px;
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
    padding-inline-start: var(--subscription-cell-padding);
  }

  .subscription-table {
    --subscription-cell-padding: 5px;
  }
}
</style>
