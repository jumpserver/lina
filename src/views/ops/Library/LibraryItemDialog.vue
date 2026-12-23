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
      <el-form-item
        v-if="mode === 'copy'"
        :label="$t('OpsLibrary.TargetWorkspace')"
        prop="workspaceId"
      >
        <el-select v-model="form.workspaceId" class="ops-library-dialog__workspace">
          <el-option
            v-for="workspace in targets"
            :key="workspace.id"
            :label="workspaceName(workspace)"
            :value="workspace.id"
          />
        </el-select>
      </el-form-item>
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
import { isTeamWorkspace } from '@/utils/jms/opsWorkspace'
import {
  buildPublishPayload,
  copyTargets,
  defaultCopyTarget,
  LIBRARY_URL,
  libraryCopyRequest,
  libraryItemUrl
} from './library'

/**
 * Template market actions that take a name:
 * - `publish`: publish a snapshot of an ad hoc or playbook template (`resourceType`, `resource`);
 * - `copy`: copy a market template into a workspace where the user has the edit role,
 *   by default the current one;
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
    const required = { required: true, message: this.$t('FieldRequiredError'), trigger: 'blur' }
    const targets = this.mode === 'copy' ? this.copyTargets() : []
    const currentRef = this.$store.getters['opsWorkspace/currentRef']
    return {
      submitting: false,
      targets,
      form: {
        name: source.name || '',
        comment: source.comment || '',
        workspaceId: defaultCopyTarget(targets, currentRef)?.id || ''
      },
      rules: {
        name: [required],
        workspaceId: [{ ...required, trigger: 'change' }]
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
    copyTargets() {
      return copyTargets(this.$store.getters['opsWorkspace/workspaces'])
    },
    workspaceName(workspace) {
      return isTeamWorkspace(workspace) ? workspace.name : this.$t('OpsWorkspace.Personal')
    },
    targetWorkspace() {
      return this.targets.find((workspace) => workspace.id === this.form.workspaceId) || null
    },
    request() {
      const name = this.form.name.trim()
      if (this.mode === 'publish') {
        const payload = buildPublishPayload(this.resourceType, this.resource, this.form)
        return this.$axios.post(LIBRARY_URL, payload)
      }
      if (this.mode === 'copy') {
        // The header names the target workspace, wherever the market is opened from.
        const { url, data, config } = libraryCopyRequest(this.item, {
          workspace: this.targetWorkspace(),
          name
        })
        return this.$axios.post(url, data, config)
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
        const target = this.mode === 'copy' ? this.targetWorkspace() : null
        const messages = {
          publish: this.$t('OpsLibrary.Published'),
          copy: target && this.$t('OpsLibrary.Copied', { name: this.workspaceName(target) }),
          edit: this.$t('UpdateSuccessMsg')
        }
        this.$message.success(messages[this.mode])
        this.$emit('done', data, target)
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

.ops-library-dialog__workspace {
  width: 100%;
}
</style>
