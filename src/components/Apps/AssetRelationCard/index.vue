<template>
  <ActionPanel
    :icon="icon"
    :pending="selection.length"
    :title="title"
    :type="type"
    class="relation-panel asset-relation-box the-box"
  >
    <div class="relation-editor">
      <AssetSelect
        ref="assetSelect"
        :can-select="canSelect"
        :disabled="isDisabled || submitLoading"
        @change="selection = $event"
      />
      <el-button
        :aria-label="[$t('Add'), title].join(' · ')"
        :disabled="isDisabled || !selection.length"
        :loading="submitLoading"
        plain
        type="primary"
        @click="addObjects"
        >{{ $t('Add') }}</el-button
      >
    </div>
  </ActionPanel>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AssetSelect from '@/components/Apps/AssetSelect/index.vue'

export default {
  name: 'AssetRelationCard',
  components: {
    ActionPanel,
    AssetSelect
  },
  props: {
    title: {
      type: String,
      default: ''
    },
    icon: {
      type: String,
      default: 'nav-server'
    },
    type: {
      type: String,
      default: 'primary'
    },
    disabled: {
      type: [Boolean, Function],
      default: false
    },
    value: {
      type: [Array, Number, String],
      default: () => []
    },
    performAdd: {
      type: Function,
      default: (objects, that) => {}
    },
    onAddSuccess: {
      type: Function,
      default: (objects, that) => {}
    },
    canSelect: {
      type: Function,
      default(row, index) {
        return true
      }
    }
  },
  data() {
    return { selection: [], submitLoading: false }
  },
  computed: {
    isDisabled() {
      return typeof this.disabled === 'function' ? this.disabled() : this.disabled
    }
  },
  methods: {
    async addObjects() {
      if (this.submitLoading || this.isDisabled) return
      const objects = this.$refs.assetSelect.getSelectedValue()
      if (!objects.length) return
      this.submitLoading = true
      try {
        await this.performAdd(objects, this)
        this.onAddSuccess(objects, this)
        this.$refs.assetSelect?.clearSelected()
      } finally {
        this.submitLoading = false
      }
    }
  }
}
</script>
