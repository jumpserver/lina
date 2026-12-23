<template>
  <el-select
    :disabled="disabled || !resource"
    :loading="loading"
    :model-value="iValue"
    class="revision-pin-select"
    @update:model-value="onInput"
  >
    <el-option v-for="item in options" :key="String(item.value)" v-bind="item" />
  </el-select>
</template>

<script>
import { normalizePin, revisionPinOptions, revisionsUrl } from '@/utils/jms/resourceRevisions'
import { revisionCommitLabel, revisionOptionLabel } from '@/utils/jms/gitProjects'

// The select treats '' as empty and shows no option: "latest" gets a value of its own.
const LATEST = 'latest'

// The revision of a referenced script or project that a job template runs: the latest
// published one (null) or a pinned version.
export default {
  name: 'RevisionPinSelect',
  props: {
    modelValue: { type: [Number, String], default: undefined },
    value: { type: [Number, String], default: undefined },
    kind: { type: String, required: true },
    // Id of the referenced resource; the revisions load whenever it changes.
    resource: { type: String, default: '' },
    disabled: { type: Boolean, default: false },
    // Taken so the form's label does not show as a placeholder.
    placeholder: { type: String, default: '' }
  },
  emits: ['input', 'update:modelValue', 'update:model-value'],
  data() {
    return { revisions: [], latest: null, loading: false }
  },
  computed: {
    iValue() {
      const raw = this.modelValue !== undefined ? this.modelValue : this.value
      return normalizePin(raw) || LATEST
    },
    options() {
      // Revisions of Git projects are commits: `v3 · abc1234`.
      const latest = revisionCommitLabel(this.latest)
      const label = latest
        ? this.$t('OpsRevision.LatestPublishedWith', { version: latest })
        : this.$t('OpsRevision.LatestPublished')
      return revisionPinOptions(this.revisions, label).map((item) => {
        const revision = this.revisions.find((rev) => rev.version === item.value)
        if (revision) return { ...item, label: revisionOptionLabel(revision) }
        return item.value === '' ? { ...item, value: LATEST } : item
      })
    }
  },
  watch: {
    resource: { immediate: true, handler: 'load' }
  },
  methods: {
    async load(resource, previous) {
      this.revisions = []
      this.latest = null
      // Another script or project: its versions differ, so follow its latest again.
      if (previous && resource !== previous && this.iValue !== LATEST) this.emitValue(null)
      if (!resource) return
      this.loading = true
      try {
        const revisions = await this.$axios.get(revisionsUrl(this.kind, resource))
        if (resource !== this.resource) return
        this.revisions = revisions || []
        this.latest = this.revisions[0] || null
      } finally {
        this.loading = false
      }
    },
    onInput(value) {
      this.emitValue(normalizePin(value))
    },
    emitValue(value) {
      this.$emit('update:modelValue', value)
      this.$emit('update:model-value', value)
      this.$emit('input', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.revision-pin-select {
  width: 100%;
}
</style>
