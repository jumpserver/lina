<template>
  <el-form-item
    class="ticket-template-bar"
    :label="$t('TicketTemplateName')"
    @keydown.esc.stop="cancel"
  >
    <div class="template-actions">
      <el-input
        ref="nameInput"
        v-model="name"
        :maxlength="256"
        :placeholder="$t('TicketTemplateName')"
        :disabled="saving"
        @keydown.enter.stop="onEnter"
      />
      <div class="template-buttons">
        <el-button type="primary" :disabled="!canSave" :loading="saving" @click="save">
          {{ $t('TicketSaveTemplate') }}
        </el-button>
        <el-button :disabled="saving" @click="cancel">{{ $t('Cancel') }}</el-button>
      </div>
    </div>
    <span v-if="hasFiles" class="help-block">{{ $t('TicketTemplateFilesExcluded') }}</span>
  </el-form-item>
</template>

<script>
export default {
  name: 'TicketTemplateBar',
  props: {
    initialName: { type: String, required: true },
    saving: Boolean,
    uploading: Boolean,
    hasFiles: Boolean
  },
  emits: ['save', 'cancel'],
  data() {
    return { name: this.initialName }
  },
  computed: {
    canSave() {
      return !this.saving && !this.uploading && Boolean(this.name.trim()) && this.name.length <= 256
    }
  },
  mounted() {
    this.$refs.nameInput.select()
  },
  methods: {
    onEnter(event) {
      if (event.isComposing) return
      event.preventDefault()
      this.save()
    },
    save() {
      if (this.canSave) this.$emit('save', this.name.trim())
    },
    cancel(event) {
      if (!this.saving && !event.isComposing) this.$emit('cancel')
    }
  }
}
</script>

<style scoped>
.ticket-template-bar {
  padding-top: 10px;
}
.template-actions,
.template-buttons {
  display: flex;
  align-items: center;
  gap: 10px;
}
.template-actions {
  width: 100%;
  flex-wrap: wrap;
}
.template-actions .el-input {
  flex: 1 1 240px;
  min-width: 0;
}
.template-buttons {
  margin-inline-start: auto;
}
.template-buttons .el-button {
  height: 30px;
  padding-inline: 12px;
  margin-left: 0;
}
</style>
