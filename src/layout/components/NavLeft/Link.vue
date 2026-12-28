<template>
  <a v-if="external" :href="item.path" target="_blank" rel="noopener"><slot /></a>
  <router-link v-else :to="location" custom v-slot="{ href, navigate }">
    <a :href="href" :aria-current="active ? 'page' : undefined" @click="navigate"><slot /></a>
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
