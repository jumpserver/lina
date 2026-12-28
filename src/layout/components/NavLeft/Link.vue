<template>
  <!-- Settings must finish the leave prompt before changing the browser hash. -->
  <component v-bind="attrs" :is="tag">
    <slot />
  </component>
</template>

<script>
import { isExternal } from '@/utils/secure'

export default {
  inject: {
    settingsLeaveGuard: { default: null }
  },
  props: {
    to: {
      type: [String, Object],
      required: true
    }
  },
  computed: {
    tag() {
      return this.attrs.to ? 'router-link' : 'a'
    },
    attrs() {
      if (typeof this.to === 'object') return { to: this.to }
      if (isExternal(this.to)) {
        return { href: this.to, target: '_blank', rel: 'noopener' }
      }
      if (this.settingsLeaveGuard) {
        return { to: this.to }
      }
      return { href: `#${this.to}` }
    }
  }
}
</script>
