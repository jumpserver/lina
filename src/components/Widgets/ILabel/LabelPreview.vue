<template>
  <ILabel
    :label="{
      name: label?.name?.trim() || $t('LabelPreviewName'),
      value: label?.value?.trim() || $t('LabelPreviewValue'),
      color: color ?? label?.color
    }"
  />
</template>

<script setup>
import ILabel from './index.vue'

defineProps({ label: Object, color: String })
</script>
