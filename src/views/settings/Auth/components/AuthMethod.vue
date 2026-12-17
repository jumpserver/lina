<template>
  <SettingsCatalogCard
    class="auth-method"
    :title="item.title"
    field-label-title
    :description="item.description"
    :heading-level="5"
    :action-label="$t('Config')"
    clickable
    :disabled="saving || !canManage"
    @manage="$emit('open')"
  >
    <template #icon>
      <img :src="item.logo" alt="" class="auth-method__logo" />
    </template>
    <template #footer-action>
      <el-switch
        :model-value="item.enabled"
        :aria-label="item.title"
        :loading="saving"
        :disabled="!canManage"
        @change="item.enabled ? $emit('disable') : $emit('open')"
      />
    </template>
  </SettingsCatalogCard>
</template>

<script>
import { SettingsCatalogCard } from '@/components/Settings'

export default {
  name: 'AuthMethod',
  components: { SettingsCatalogCard },
  props: {
    item: { type: Object, required: true },
    saving: Boolean
  },
  emits: ['open', 'disable'],
  computed: {
    canManage() {
      return this.$hasPerm('settings.change_auth')
    }
  }
}
</script>

<style scoped>
.auth-method.settings-catalog-card--disabled {
  cursor: default;
}

.auth-method__logo {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
</style>
