<template>
  <div>
    <SettingsManageButton
      :target="title"
      :icon-size="18"
      :aria-label="$t('ToolSettings.UseTool', { name: title })"
      :disabled="disabled"
      @click="visible = true"
    >
      <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10" fill="none" stroke-width="2" />
        <path d="M10 8.5 16 12l-6 3.5Z" stroke-width="1" />
      </svg>
    </SettingsManageButton>
    <SettingsDialog
      v-model:visible="visible"
      :title="title"
      :description="$t('ToolSettings.' + tool.name + 'Help')"
      width="580px"
      max-height="740px"
      @close="runner?.stop()"
    >
      <div class="tool-parameters" :data-tool="tool.type">
        <SettingsForm
          layout="custom"
          url=""
          :active="false"
          :muted-controls="false"
          :need-get-object-detail="false"
          :remote-fields-meta="{}"
          :fields="tool.fields"
          :fields-meta="fieldsMeta"
          :dividers="tool.dividers"
          :column-count="1"
          :can-submit="!disabled"
          save-mode="manual"
        >
          <template #[actionSlot]>
            <ToolRun v-if="visible" ref="run" :tool="tool" />
          </template>
        </SettingsForm>
      </div>
      <template #footer>
        <el-button v-if="runner?.running" type="danger" @click="runner.stop()">
          <i class="fa fa-stop" aria-hidden="true" />{{ $t('Stop') }}
        </el-button>
        <template v-else>
          <el-button class="dialog-cancel-action" @click="visible = false">
            {{ $t('Cancel') }}
          </el-button>
          <el-button
            type="primary"
            :disabled="!runner || runner.validating"
            @click="runner.start()"
          >
            {{ $t('Test') }}
          </el-button>
        </template>
      </template>
    </SettingsDialog>
  </div>
</template>

<script>
import { useTemplateRef } from 'vue'
import { SettingsDialog, SettingsForm } from '@/components/Settings'
import SettingsManageButton from '@/components/Settings/SettingsManageButton.vue'
import { createToolFields } from './config'
import ToolRun from './ToolRun.vue'

export default {
  name: 'ToolDialog',
  inheritAttrs: false,
  components: { SettingsDialog, SettingsForm, SettingsManageButton, ToolRun },
  props: {
    tool: { type: Object, required: true },
    disabled: Boolean
  },
  setup() {
    return { runner: useTemplateRef('run') }
  },
  data() {
    return { visible: false, fieldsMeta: createToolFields(this.$t, this.tool) }
  },
  computed: {
    title() {
      return this.$t('ToolSettings.' + this.tool.name)
    },
    actionSlot() {
      return '$id:' + this.tool.fields.at(-1)
    }
  }
}
</script>

<style scoped lang="scss">
.fa {
  margin-inline-end: 6px;
  font-size: 10px;
}

.tool-parameters {
  container: tool-parameters / inline-size;
  --settings-control-width: 320px;
}

.tool-parameters :deep(.el-form-item__content > .filter-field) {
  width: var(--settings-control-width);
}

@container tool-parameters (max-width: 470px) {
  .tool-parameters :deep(.settings-data-form) {
    --settings-number-control-width: 100%;
    --settings-control-width: 100%;
  }
}
</style>
