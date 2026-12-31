<template>
  <a v-if="external" :href="item.path" target="_blank" rel="noopener"><slot /></a>
  <router-link v-else :to="location" custom v-slot="{ href, navigate }">
    <a :href="href" :aria-current="active ? 'page' : undefined" @click="follow($event, navigate)">
      <slot />
    </a>
  </router-link>
</template>

<script>
import { isExternal } from '@/utils/secure'

export default {
  inject: ['sidebarTabs'],
  props: {
    item: { type: Object, required: true },
    active: Boolean
  },
  methods: {
    follow(event, navigate) {
      if (event.defaultPrevented) return
      const navigation = navigate(event)
      // RouterLink leaves modified clicks and new tabs to the browser.
      if (event.defaultPrevented) this.sidebarTabs.onNavigate(this.item, navigation)
    }
  },
  computed: {
    external() {
      return isExternal(this.item.path)
    },
    location() {
      return this.sidebarTabs.location(this.item)
    }
  }
}
</script>
