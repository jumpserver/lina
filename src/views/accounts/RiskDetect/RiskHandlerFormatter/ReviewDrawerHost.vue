<template>
  <Drawer
    v-if="visible || opened"
    :visible="visible"
    :title="title"
    :component-props="{ drawerContext: { isDrawer: true, action: 'detail' } }"
    class="risk-review-drawer"
    @open="opened = true"
    @closed="opened = false"
    @update:visible="$emit('update:visible', $event)"
  >
    <template #heading>
      <DetailHeading :title="title" :icon="{ name: 'nav-shield-alert' }" :badges="badges" />
    </template>
    <ReviewDrawer
      v-bind="$attrs"
      :row="row"
      :rows="rows"
      :status-labels="riskStatus.choiceLabels"
    />
  </Drawer>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Drawer from '@/components/Drawer/index.vue'
import DetailHeading from '@/layout/components/GenericDetailPage/DetailHeading.vue'
import ReviewDrawer from './ReviewDrawer.vue'
import { riskStatus } from './const'

defineOptions({ inheritAttrs: false })
defineEmits(['update:visible'])
const props = defineProps({
  visible: Boolean,
  row: { type: Object, required: true },
  rows: { type: Array, default: null }
})
const { t } = useI18n()
// Mount one detail drawer on demand and keep it through its closing animation.
const opened = ref(false)
const title = computed(() =>
  props.rows ? `${t('RiskReview')} (${props.rows.length})` : t('RiskReview')
)
const badges = computed(() => {
  const counts = new Map()
  for (const { status } of props.rows ?? [props.row]) {
    const value = status?.value ?? status
    const text = riskStatus.choiceLabels[value] || status?.label
    if (!text) continue
    const badge = counts.get(value)
    if (badge) badge.count++
    else counts.set(value, { key: value, text, level: value === '1' ? 'ok' : 'muted', count: 1 })
  }
  return Array.from(counts.values(), ({ count, ...badge }) => ({
    ...badge,
    text: counts.size > 1 ? `${badge.text} (${count})` : badge.text
  }))
})
</script>
