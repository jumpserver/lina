<template>
  <SettingsFormPanel alignment="start" constrain-surface :max-width="1000" :control-width="560">
    <GenericCreateUpdateForm
      v-bind="iConfig"
      class="settings-field-labels"
      @submit-success="submitSuccess"
    />
  </SettingsFormPanel>
</template>

<script>
import { SettingsFormPanel } from '@/components/Settings'
import { GenericCreateUpdateForm } from '@/layout/components'

export default {
  name: 'Base',
  components: {
    SettingsFormPanel,
    GenericCreateUpdateForm
  },
  props: {
    config: {
      type: Object,
      default: () => ({})
    },
    enableField: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      visible: false
    }
  },
  computed: {
    iConfig() {
      return this.config
    }
  },
  methods: {
    submitSuccess(res) {
      this.$emit('input', !!res[this.enableField])
      this.visible = false
    }
  }
}
</script>

<style lang="scss" scoped></style>
