<template>
  <div v-loading="loading" class="webhook-event-select">
    <el-radio-group :disabled="disabled" :model-value="mode" @change="changeMode">
      <el-radio value="all">{{ $t('Webhooks.AllEvents') }}</el-radio>
      <el-radio value="selected">{{ $t('Webhooks.SelectedEvents') }}</el-radio>
    </el-radio-group>
    <div v-if="isAll" class="webhook-event-select__hint">{{ $t('Webhooks.AllEventsHelp') }}</div>
    <el-alert
      v-if="!isAll && loadError"
      :closable="false"
      :title="loadError"
      show-icon
      type="error"
    />
    <div v-for="group in isAll ? [] : groups" :key="group.id" class="webhook-event-select__group">
      <el-checkbox
        :disabled="disabled"
        :indeterminate="isIndeterminate(group)"
        :model-value="isAllSelected(group)"
        class="webhook-event-select__category"
        @change="toggleGroup(group, $event)"
      >
        {{ group.label }}
      </el-checkbox>
      <el-checkbox-group
        :disabled="disabled"
        :model-value="selected"
        class="webhook-event-select__events"
        @update:model-value="emitValue"
      >
        <el-checkbox v-for="event in group.events" :key="event.value" :value="event.value">
          {{ event.label }}
          <span class="webhook-event-select__code">{{ event.value }}</span>
        </el-checkbox>
      </el-checkbox-group>
    </div>
  </div>
</template>

<script>
import { getWebhookMetadata } from '@/api/webhooks'
import { ALL_EVENTS } from '../const'

export default {
  name: 'WebhookEventSelect',
  // DataForm binds input listeners; keep native events from the inner checkboxes off the root.
  inheritAttrs: false,
  props: {
    value: {
      type: Array,
      default: () => []
    },
    disabled: {
      type: Boolean,
      default: false
    }
  },
  emits: ['input'],
  data() {
    return {
      events: [],
      loading: true,
      loadError: '',
      // The selection before switching to all events, restored when switching back.
      lastSelected: []
    }
  },
  computed: {
    selected() {
      return Array.isArray(this.value) ? this.value : []
    },
    isAll() {
      return this.selected.includes(ALL_EVENTS)
    },
    mode() {
      return this.isAll ? 'all' : 'selected'
    },
    groups() {
      const groups = new Map()
      for (const event of this.events) {
        if (!groups.has(event.category)) {
          groups.set(event.category, {
            id: event.category,
            label: event.category_label,
            events: []
          })
        }
        groups.get(event.category).events.push(event)
      }
      return [...groups.values()]
    }
  },
  async created() {
    try {
      const metadata = await getWebhookMetadata()
      this.events = metadata.events || []
    } catch {
      this.loadError = this.$t('Webhooks.MetadataLoadFailed')
    } finally {
      this.loading = false
    }
  },
  methods: {
    changeMode(mode) {
      if (mode === 'all') {
        this.lastSelected = this.selected
        this.emitValue([ALL_EVENTS])
      } else {
        this.emitValue(this.lastSelected)
      }
    },
    selectedIn(group) {
      return group.events.filter((event) => this.selected.includes(event.value))
    },
    isAllSelected(group) {
      return this.selectedIn(group).length === group.events.length
    },
    isIndeterminate(group) {
      const count = this.selectedIn(group).length
      return count > 0 && count < group.events.length
    },
    toggleGroup(group, checked) {
      const codes = group.events.map((event) => event.value)
      const rest = this.selected.filter((code) => !codes.includes(code))
      this.emitValue(checked ? [...rest, ...codes] : rest)
    },
    emitValue(value) {
      this.$emit('input', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.webhook-event-select {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-height: 32px;
}

.webhook-event-select__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.webhook-event-select__category {
  font-weight: 600;
}

.webhook-event-select__events {
  display: flex;
  flex-wrap: wrap;
  column-gap: 16px;
  padding-left: 24px;
}

.webhook-event-select__code {
  margin-left: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
