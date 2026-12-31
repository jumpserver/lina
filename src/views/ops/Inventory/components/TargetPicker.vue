<template>
  <ResourceSelect
    v-if="kind === 'assets' && isTeam"
    :disabled="disabled"
    :model-value="assetValue"
    v-bind="poolProps"
    @update:model-value="emitIds"
  />
  <AssetSelect
    v-else-if="kind === 'assets'"
    :disabled="disabled"
    :value="assetValue"
    base-url="/api/v1/perms/users/self/assets/"
    user-assets
    @update:model-value="emitIds"
  />
  <Select2
    v-else
    :ajax="ajax"
    :disabled="disabled"
    :model-value="ids"
    :placeholder="placeholder"
    multiple
    @change-options="$emit('options', $event)"
    @load-initial-options-done="$emit('options', $event)"
    @update:model-value="emitIds"
  />
</template>

<script>
import AssetSelect from '@/components/Apps/AssetSelect'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect/index.vue'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import { idList } from '@/utils/jms/targets'
import { poolAssetSelectProps } from '@/views/ops/Workspace/poolAssets'

/**
 * Picks the assets, nodes, tags or platforms of targets, scoped like runs: team
 * workspaces pick assets of their pool, personal ones the user's own permitted assets
 * and nodes. `refs` (the API's names of referenced ids) label what is already picked.
 */
export default {
  name: 'TargetPicker',
  components: { AssetSelect, ResourceSelect, Select2 },
  props: {
    modelValue: { type: Array, default: () => [] },
    kind: { type: String, required: true },
    refs: { type: Object, default: () => ({}) },
    disabled: { type: Boolean, default: false },
    placeholder: { type: String, default: '' }
  },
  emits: ['update:modelValue', 'change', 'options'],
  data() {
    return {
      isTeam: this.$store.getters['opsWorkspace/perms'].isTeam,
      poolProps: poolAssetSelectProps(this.$t)
    }
  },
  computed: {
    ids() {
      const ids = idList(this.modelValue)
      return this.kind === 'platforms' ? ids.map((id) => (/^\d+$/.test(id) ? Number(id) : id)) : ids
    },
    // Objects with names, so pickers show what is picked without looking it up.
    assetValue() {
      return this.ids.map((id) => {
        const item = this.refs?.assets?.[id]
        return item ? { id, name: item.name, address: item.address } : id
      })
    },
    ajax() {
      if (this.kind === 'nodes') {
        return {
          url: this.isTeam ? '/api/v1/assets/nodes/' : '/api/v1/perms/users/self/nodes/',
          filterOption: (item) => item.value !== 'favorite',
          transformOption: (item) => ({ label: item.full_value || item.name, value: item.id })
        }
      }
      if (this.kind === 'labels') {
        return {
          url: '/api/v1/labels/labels/',
          transformOption: (item) => ({ label: `${item.name}:${item.value}`, value: item.id })
        }
      }
      return {
        url: '/api/v1/assets/platforms/',
        transformOption: (item) => ({ label: item.name, value: item.id })
      }
    }
  },
  methods: {
    emitIds(value) {
      const ids = this.kind === 'platforms' ? idList(value).map(Number) : idList(value)
      const same =
        ids.length === this.ids.length && ids.every((id, i) => String(id) === String(this.ids[i]))
      if (same) return
      this.$emit('update:modelValue', ids)
      this.$emit('change', ids)
    }
  }
}
</script>
