<template>
  <SegmentedControl
    v-model="mode"
    :aria-label="$t('NotificationTemplates.ViewMode')"
    :options="[
      { value: 'both', label: $t('NotificationTemplates.EditAndPreview') },
      { value: 'edit', label: $t('NotificationTemplates.EditOnly') },
      { value: 'preview', label: $t('NotificationTemplates.PreviewOnly') }
    ]"
  />
</template>

<script setup>
import SegmentedControl from '@/components/Common/SegmentedControl'

const mode = defineModel({ type: String, required: true })
</script>
