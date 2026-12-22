<template>
  <button
    type="button"
    class="settings-section-toggle"
    :class="{ 'settings-section-toggle--marked': marked }"
    :aria-expanded="expanded"
    @click="toggle"
  >
    <slot />
    <SettingsExpandIcon :expanded="expanded" />
  </button>
</template>

<script setup>
import { nextTick } from 'vue'
import SettingsExpandIcon from './SettingsExpandIcon.vue'

const props = defineProps({ expanded: Boolean, marked: Boolean })
const emit = defineEmits(['toggle'])

async function toggle(event) {
  const button = event.currentTarget
  const collapsing = props.expanded
  emit('toggle')
  // A pinned heading returns to its original position when its section collapses.
  if (collapsing) {
    await nextTick()
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
</script>
