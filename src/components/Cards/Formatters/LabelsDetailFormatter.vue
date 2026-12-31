<template>
  <div class="resource-labels">
    <template v-if="value?.length">
      <ILabel
        v-for="item in value"
        :key="typeof item === 'string' ? item : item.id || [item.name, item.value].join(':')"
        :label="item"
      />
    </template>
    <span v-else>-</span>
  </div>
</template>

<script>
import ILabel from '@/components/Widgets/ILabel/index.vue'

export default {
  name: 'LabelsDetailFormatter',
  components: { ILabel },
  props: {
    label: {
      type: String,
      default: ''
    },
    value: {
      type: Array,
      default: () => []
    }
  }
}
</script>

<style scoped>
.resource-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
</style>
