<template>
  <div class="schedule-preview" aria-live="polite">
    <span v-if="error" class="text-danger">{{ error }}</span>
    <template v-else-if="preview">
      <time :datetime="preview.next_run">{{ display }}</time>
      <span class="zone">{{ preview.timezone }}</span>
    </template>
    <el-icon v-else-if="loading" class="is-loading"><Loading /></el-icon>
    <span v-else>—</span>
    <span v-if="pinsLatest" class="zone">{{ t('OpsJobConsole.SchedulePinHelp') }}</span>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { Loading } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { FORM_RENDERER_KEY } from '@/components/Form/DataForm/components/el-form-renderer/context'
import { responseErrorText } from '@/views/ops/Binding/messages'
import request from '@/utils/request'
import { schedulePayload } from './schedule'

const props = defineProps({ job: String })
const { t, locale } = useI18n()
const form = inject(FORM_RENDERER_KEY)
const preview = ref(null)
const error = ref('')
const loading = ref(false)
const display = computed(() =>
  new Date(preview.value.next_run).toLocaleString(locale.value.replace('_', '-'), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: preview.value.timezone
  })
)

// The renderer initializes its context after child components mount.
const ready = ref(false)
const pinsLatest = computed(() => {
  if (!ready.value || props.job) return false
  const value = form.getFormValue()
  return (
    value.execution_source === 'project' &&
    ((value.project && !value.project_revision) || (value.script && !value.script_revision))
  )
})
onMounted(() => nextTick(() => (ready.value = true)))
watch(
  () => ready.value && JSON.stringify(schedulePayload(form.getFormValue())),
  (key, _, onCleanup) => {
    const schedule = JSON.parse(key)
    preview.value = null
    error.value = ''
    loading.value = Boolean(schedule.crontab || schedule.interval)
    if (!loading.value) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const data = await request.post(
          '/api/v1/ops/job-templates/preview-schedule/',
          { ...schedule, job: props.job },
          { signal, disableFlashErrorMsg: true }
        )
        if (!signal.aborted) preview.value = data
      } catch (err) {
        if (!signal.aborted) error.value = responseErrorText(err.response?.data) || t('LoadFailed')
      } finally {
        if (!signal.aborted) loading.value = false
      }
    }, 350)
    onCleanup(() => {
      clearTimeout(timer)
      controller.abort()
    })
  }
)
</script>

<style scoped>
.schedule-preview {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.zone {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
