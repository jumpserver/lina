<template>
  <span :title="commit || undefined">{{ text }}</span>
</template>

<script>
import { revisionsUrl } from '@/utils/jms/resourceRevisions'
import { revisionCommitLabel } from '@/utils/jms/gitProjects'

// The revision of a referenced script or project a job template is pinned to, or the
// latest published one, with its commit for Git projects: `v3 · abc1234`.
export default {
  name: 'RevisionPinText',
  props: {
    kind: { type: String, required: true },
    resource: { type: String, default: '' },
    // The pinned version; empty follows the latest published one.
    version: { type: Number, default: null }
  },
  data() {
    return { revisions: [] }
  },
  computed: {
    revision() {
      if (this.version) {
        return (
          this.revisions.find((item) => item.version === this.version) || {
            version: this.version
          }
        )
      }
      return this.revisions[0] || null
    },
    commit() {
      return this.revision?.commit || ''
    },
    text() {
      const label = revisionCommitLabel(this.revision)
      if (this.version) return label
      return label
        ? this.$t('OpsRevision.LatestPublishedWith', { version: label })
        : this.$t('OpsRevision.LatestPublished')
    }
  },
  watch: {
    resource: { immediate: true, handler: 'load' }
  },
  methods: {
    async load(resource) {
      this.revisions = []
      if (!resource) return
      try {
        const data = await this.$axios.get(revisionsUrl(this.kind, resource), {
          disableFlashErrorMsg: true
        })
        if (resource === this.resource) this.revisions = data || []
      } catch {
        // The version number is shown alone.
      }
    }
  }
}
</script>
