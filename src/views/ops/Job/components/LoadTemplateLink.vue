<template>
  <div>
    <el-button link type="primary" :disabled="disabled" @click="showOpenAdhocDialog = true">
      <template #icon><CopyDocument /></template>
      {{ $t('LoadTemplate') }}
    </el-button>
    <AdhocOpenDialog
      v-if="showOpenAdhocDialog"
      v-model:visible="showOpenAdhocDialog"
      @select="onSelectAdhoc"
    />
  </div>
</template>

<script>
import { AdhocOpenDialog } from '../asyncComponents'

export default {
  name: 'LoadTemplateLink',
  components: { AdhocOpenDialog },
  inheritAttrs: false,
  inject: { expandFormFields: { default: null } },
  props: { disabled: Boolean },
  emits: ['select'],
  data() {
    return {
      showOpenAdhocDialog: false
    }
  },
  methods: {
    onSelectAdhoc(script) {
      this.$emit('select', script)
      if (script.variable?.length) this.expandFormFields?.(['variable'])
    }
  }
}
</script>
