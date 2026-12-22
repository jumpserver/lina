<template>
  <img
    :src="icon"
    :data-tone="tone"
    class="tree-platform-icon"
    alt=""
    draggable="false"
    @error="failedSrc = src"
  />
</template>

<script>
import { loadPlatformIcon } from '@/utils/jms/index'

// Match the actual artwork, not the platform's type. Uploaded icons keep their own colors.
const tones = {
  monochrome: ['device', 'general', 'other', 'gpt', 'private', 'macos'],
  fine: ['mysql', 'centos', 'almalinux', 'debian'],
  muted: [
    'cisco',
    'dameng',
    'mariadb',
    'oracle',
    'sqlserver',
    'ruijie',
    'h3c',
    'unix',
    'cloud',
    'custom',
    'database',
    'host'
  ]
}

// Local fallbacks may be bundled as data URLs. Core serves hashed filenames.
const fallbackIcon = loadPlatformIcon('', 'other')
const iconTones = new Map([[fallbackIcon, 'monochrome']])
for (const [tone, names] of Object.entries(tones)) {
  for (const name of names) {
    iconTones.set(name, tone)
    const local = loadPlatformIcon('', name)
    if (local !== fallbackIcon) iconTones.set(local, tone)
  }
}

export default {
  name: 'TreePlatformIcon',
  props: {
    src: { type: String, required: true }
  },
  data() {
    return { failedSrc: null }
  },
  computed: {
    icon() {
      return this.failedSrc === this.src ? fallbackIcon : this.src
    },
    tone() {
      const name = this.icon.match(/\/img\/platforms\/([\w-]+)\./)?.[1]
      return iconTones.get(name || this.icon)
    }
  }
}
</script>

<style scoped>
.tree-platform-icon {
  display: block;
  flex: none;
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  object-fit: contain;
}

html.dark .tree-platform-icon[data-tone='monochrome'] {
  filter: brightness(0) invert(82%);
}

html.dark .tree-platform-icon[data-tone='fine'] {
  filter: invert(85%) hue-rotate(180deg) drop-shadow(0 0 0 rgb(255 255 255 / 35%));
}

html.dark .tree-platform-icon[data-tone='muted'] {
  filter: contrast(60%) brightness(160%) saturate(115%);
}
</style>
