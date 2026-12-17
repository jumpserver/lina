<template>
  <SettingsLoadState v-if="!form" :failed="failed" @retry="load" />
  <slot v-else v-bind="form" />
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { getActionMeta } from '@/api/common'
import request from '@/utils/request'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'

const props = defineProps({
  url: { type: String, required: true },
  initial: { type: Object, default: null },
  enableKey: { type: String, default: '' }
})
const form = shallowRef(null)
const failed = ref(false)
let controller

async function load() {
  failed.value = false
  controller = new AbortController()
  const config = { signal: controller.signal, disableFlashErrorMsg: true }
  try {
    // Fetch independent settings and field definitions in parallel. Basic
    // settings already came with the list of enabled authentication methods.
    const [values, meta] = await Promise.all([
      props.initial ?? request.get(props.url, config),
      request.options(props.url, config)
    ])
    if (config.signal.aborted) return
    form.value = {
      url: props.url,
      initial: values,
      initialDraft:
        props.enableKey && values[props.enableKey] === false ? { [props.enableKey]: true } : null,
      needGetObjectDetail: false,
      remoteFieldsMeta: getActionMeta(meta, 'patch')
    }
  } catch {
    if (config.signal.aborted) return
    controller.abort()
    failed.value = true
  }
}

load()
onBeforeUnmount(() => controller.abort())
</script>
