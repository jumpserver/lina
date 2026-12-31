<template>
  <img :src="image" :data-platform-icon="builtin" alt="" @error="failedSrc = src" />
</template>

<script>
import { getAssetUrl } from '@/utils/assets'

// The local fallback can be inlined as a data URL in production. Only match
// the bundled artwork or Core's built-in catalog, never an uploaded filename.
const bundled = import.meta.glob('@/assets/img/icons/*.{png,svg}', {
  eager: true,
  import: 'default'
})
const localNames = new Map(
  Object.entries(bundled).map(([path, url]) => [url, path.split('/').pop().split('.')[0]])
)
const icons = {
  gateway: getAssetUrl('img/icons/gateway.svg'),
  website: getAssetUrl('img/icons/website.svg')
}
const fallback = getAssetUrl('img/icons/other.png')

export default {
  name: 'PlatformIcon',
  props: {
    src: { type: String, default: '' }
  },
  data() {
    return { failedSrc: null }
  },
  computed: {
    builtin() {
      if (!this.src || this.failedSrc === this.src) return 'other'
      return localNames.get(this.src) || this.src.match(/\/img\/platforms\/([\w-]+)\./)?.[1]
    },
    image() {
      if (!this.src || this.failedSrc === this.src) return fallback
      return Object.hasOwn(icons, this.builtin) ? icons[this.builtin] : this.src
    }
  }
}
</script>

<style scoped lang="scss">
@use '@/styles/platform-icons';
</style>
