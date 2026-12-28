<template>
  <Dialog
    v-bind="$attrs"
    :title="$t('OpsGitProject.ImportZip')"
    confirm-title="Import"
    width="520px"
    :disabled-status="submitting"
    @update:visible="$emit('update:visible', $event)"
    @cancel="$emit('update:visible', false)"
    @confirm="onSubmit"
  >
    <el-form label-position="top">
      <el-form-item :label="$t('Type')">
        <el-radio-group v-model="kind">
          <el-radio value="auto">{{ $t('AutoDetect') }}</el-radio>
          <el-radio value="script">{{ $t('Script') }}</el-radio>
          <el-radio value="playbook">{{ $t('Playbook') }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item :error="error">
        <el-upload
          ref="upload"
          :auto-upload="false"
          :limit="1"
          :on-change="onFileChange"
          :on-remove="onRemove"
          accept=".zip"
          action=""
          class="project-upload"
          drag
        >
          <el-icon><Upload /></el-icon>
          <div class="el-upload__text">{{ $t('DragUploadFileInfo') }}</div>
          <template #tip>
            <div class="el-upload__tip">{{ $t('OpsGitProject.ZipHelp') }}</div>
          </template>
        </el-upload>
      </el-form-item>
    </el-form>
  </Dialog>
</template>

<script>
import { Dialog } from '@/components'
import { uploadProject } from '@/api/ops'

export default {
  components: { Dialog },
  emits: ['completed', 'update:visible'],
  data() {
    return { kind: 'auto', file: null, error: '', submitting: false }
  },
  methods: {
    onRemove() {
      this.file = null
      this.error = ''
    },
    onFileChange(file) {
      this.onRemove()
      if (!file.name.toLowerCase().endsWith('.zip')) {
        this.$refs.upload.clearFiles()
        this.error = this.$t('UploadZipTips')
        return
      }
      this.file = file.raw
    },
    async onSubmit() {
      if (this.submitting) return
      if (!this.file) {
        this.error = this.$t('UploadZipTips')
        return
      }
      const form = new FormData()
      form.append('path', this.file)
      if (this.kind !== 'auto') form.append('kind', this.kind)
      this.submitting = true
      try {
        await uploadProject(form)
        this.$emit('update:visible', false)
        this.$emit('completed')
        this.$message.success(this.$t('UploadSucceed'))
      } catch (error) {
        const data = error?.response?.data
        this.error = [].concat(data?.path || data?.name || data?.detail || error.message).join(' ')
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.project-upload {
  width: 100%;
  :deep(.el-upload),
  :deep(.el-upload-dragger) {
    width: 100%;
  }
}
</style>
