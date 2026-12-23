<template>
  <div v-loading="loading" class="webhook-event-select">
    <el-radio-group :disabled="disabled" :model-value="mode" @change="changeMode">
      <el-radio value="all">{{ $t('Webhooks.AllEvents') }}</el-radio>
      <el-radio value="selected">{{ $t('Webhooks.SelectedEvents') }}</el-radio>
    </el-radio-group>
    <div v-if="isAll" class="webhook-event-select__hint">{{ $t('Webhooks.AllEventsHelp') }}</div>
    <el-alert v-else-if="loadError" :closable="false" :title="loadError" show-icon type="error" />
    <BasicTree
      v-else-if="!loading && groups.length"
      :tree="tree"
      :model-value="selected"
      :default-expanded="expandedGroups"
      :disabled="disabled"
      @change="emitValue"
    />
  </div>
</template>

<script>
import BasicTree from '@/components/Form/FormFields/BasicTree.vue'
import { getWebhookMetadata } from '@/api/webhooks'
import { ALL_EVENTS, PING_EVENT } from '../const'

export default {
  name: 'WebhookEventSelect',
  components: { BasicTree },
  // Only forward the event codes, never native checkbox input events.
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
        if (event.value === PING_EVENT) continue
        if (!groups.has(event.category)) {
          groups.set(event.category, {
            value: `category:${event.category}`,
            label: event.category_label,
            children: []
          })
        }
        groups.get(event.category).children.push({
          value: event.value,
          label: `${event.label} (${event.value})`
        })
      }
      return [...groups.values()]
    },
    tree() {
      // BasicTree emits leaves only, so checking the root never subscribes to future events.
      return [
        {
          value: 'root:events',
          label: this.$t('Webhooks.SelectCurrentEvents'),
          children: this.groups
        }
      ]
    },
    expandedGroups() {
      // Expand saved selections on mount without reopening branches the user collapsed.
      const selected = new Set(this.lastSelected)
      return this.groups
        .filter((group) => group.children.some((event) => selected.has(event.value)))
        .map((group) => group.value)
    }
  },
  async created() {
    if (!this.isAll) this.lastSelected = this.selected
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
</style>
