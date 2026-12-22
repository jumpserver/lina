<template>
  <!-- Router links preserve the previous page and run leave guards before the URL changes. -->
  <component v-bind="attrs" :is="tag">
    <slot />
  </component>
</template>

<script>
import { isExternal } from '@/utils/secure'

export default {
  props: {
    to: {
      type: String,
      required: true
    }
  },
  computed: {
    tag() {
      return isExternal(this.to) ? 'a' : 'router-link'
    },
    attrs() {
      if (isExternal(this.to)) {
        return { href: this.to, target: '_blank', rel: 'noopener' }
      }
      return { to: this.to }
    }
  }
}
</script>
