<template>
  <Dialog
    :visible="true"
    :title="title"
    :confirm-title="confirmTitle"
    :disabled-status="submitting"
    width="560px"
    @cancel="$emit('close')"
    @confirm="submit"
    @update:visible="!$event && $emit('close')"
  >
    <el-alert v-if="help" type="info" :closable="false" class="ops-library-dialog__intro">
      {{ help }}
    </el-alert>
    <el-form ref="form" :model="form" :rules="rules" label-position="top" @submit.prevent>
      <el-form-item :label="mode === 'copy' ? $t('OpsLibrary.CopyName') : $t('Name')" prop="name">
        <el-input v-model="form.name" maxlength="128" />
      </el-form-item>
      <el-form-item v-if="mode !== 'copy'" :label="$t('Comment')" prop="comment">
        <el-input v-model="form.comment" type="textarea" :rows="3" />
      </el-form-item>
    </el-form>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import { buildPublishPayload, LIBRARY_URL, libraryItemUrl } from './library'

/**
 * Template market actions that take a name:
 * - `publish`: publish a snapshot of an ad hoc or playbook template (`resourceType`, `resource`);
 * - `copy`: copy a market template into the current workspace;
 * - `edit`: change the name and description of a market template.
 */
export default {
  name: 'LibraryItemDialog',
  components: { Dialog },
  props: {
    mode: { type: String, required: true },
    item: { type: Object, default: null },
    resource: { type: Object, default: null },
    resourceType: { type: String, default: '' }
  },
  emits: ['close', 'done'],
  data() {
    const source = this.item || this.resource || {}
    return {
      submitting: false,
      form: { name: source.name || '', comment: source.comment || '' },
      rules: {
        name: [{ required: true, message: this.$t('FieldRequiredError'), trigger: 'blur' }]
      }
    }
  },
  computed: {
    title() {
      return {
        publish: this.$t('OpsLibrary.Publish'),
        copy: this.$t('OpsLibrary.CopyToWorkspace'),
        edit: this.$t('OpsLibrary.Edit')
      }[this.mode]
    },
    confirmTitle() {
      // Dialog translates its button title.
      return this.mode === 'copy' ? 'Copy' : 'Confirm'
    },
    help() {
      if (this.mode === 'publish') return this.$t('OpsLibrary.PublishHelp')
      if (this.mode === 'copy') return this.$t('OpsLibrary.CopyHelp')
      return ''
    }
  },
  methods: {
    request() {
      const name = this.form.name.trim()
      if (this.mode === 'publish') {
        const payload = buildPublishPayload(this.resourceType, this.resource, this.form)
        return this.$axios.post(LIBRARY_URL, payload)
      }
      if (this.mode === 'copy') {
        // Copied into the workspace selected in the job center (the request header).
        return this.$axios.post(libraryItemUrl(this.item.id, 'copy'), { name })
      }
      return this.$axios.patch(libraryItemUrl(this.item.id), { name, comment: this.form.comment })
    },
    async submit() {
      try {
        await this.$refs.form.validate()
      } catch {
        return
      }
      this.submitting = true
      try {
        const data = await this.request()
        const messages = {
          publish: this.$t('OpsLibrary.Published'),
          copy: this.$t('OpsLibrary.Copied'),
          edit: this.$t('UpdateSuccessMsg')
        }
        this.$message.success(messages[this.mode])
        this.$emit('done', data)
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-library-dialog__intro {
  margin-bottom: 16px;
}
</style>
