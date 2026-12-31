<script setup>
import { computed, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { recalculateSessionCommandAmount } from '@/api/sessions'
import { hasPerm } from '@/composables/usePermission'

defineOptions({ inheritAttrs: false })
const props = defineProps({ session: { type: Object, required: true } })
const emit = defineEmits(['recalculated'])
const { t } = useI18n()
const loading = shallowRef(false)
const canRecalculate = computed(
  () =>
    props.session.is_finished &&
    hasPerm(['terminal.view_session', 'terminal.view_command', 'terminal.change_session'])
)

async function recalculate() {
  if (loading.value || !canRecalculate.value) return
  const id = props.session.id
  loading.value = true
  try {
    const result = await recalculateSessionCommandAmount(id)
    if (id !== props.session.id) return
    emit('recalculated', result)
    ElMessage.success(t('SessionCommandCount.Recalculated', { total: result.command_amount }))
  } catch (error) {
    if (id !== props.session.id) return
    const messages = {
      session_not_finished: t('SessionCommandCount.StillActive'),
      command_amount_changed: t('SessionCommandCount.Changed'),
      command_amount_lower: t('SessionCommandCount.Lower'),
      command_storage_unavailable: t('SessionCommandCount.Unavailable')
    }
    ElMessage.error(messages[error.response?.data?.code] || t('SessionCommandCount.Failed'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <el-space wrap>
    <span>{{ session.command_amount ?? '-' }}</span>
    <el-button v-if="canRecalculate" link type="primary" :loading="loading" @click="recalculate">
      {{ t('SessionCommandCount.Recalculate') }}
    </el-button>
  </el-space>
</template>
