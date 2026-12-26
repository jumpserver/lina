<template>
  <router-link
    v-if="$hasPerm('labels.view_label') && $router.hasRoute('LabelList')"
    class="label-filter__link"
    :to="{ name: 'LabelList', query: { oid: $route.query.oid } }"
    target="_blank"
    rel="noopener"
    @click="$emit('visit')"
  >
    <span v-button-tooltip.overflow="$t('TagList')">{{ $t('TagList') }}</span>
    <el-icon><TopRight /></el-icon>
  </router-link>
</template>

<script>
export default {
  name: 'LabelListLink',
  emits: ['visit']
}
</script>
