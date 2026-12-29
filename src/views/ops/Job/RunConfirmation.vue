<template>
  <Dialog
    :visible="true"
    :title="$t('RunJob') + ' · ' + preview.name"
    width="680px"
    :show-confirm="!!preview.runnable && !preview.required_error"
    :confirm-title="preview.check ? 'OpsRunOptions.DryRun' : 'OpsRunOptions.LiveRun'"
    @confirm="$emit('confirm')"
    @cancel="$emit('cancel')"
    @update:visible="!$event && $emit('cancel')"
  >
    <el-alert
      v-if="preview.check"
      :closable="false"
      type="info"
      :title="$t('OpsRunOptions.DryRunHelp')"
    />
    <el-alert
      v-if="preview.draft && !preview.check"
      :closable="false"
      type="warning"
      :title="$t('OpsRevision.RunDraftHelp')"
    />
    <el-alert
      v-if="preview.changed && preview.versions.template"
      :closable="false"
      type="warning"
      :title="$t('OpsRevision.UnpublishedTip')"
    />
    <el-descriptions :column="1" border class="run-summary">
      <el-descriptions-item :label="$t('Workspace')">{{
        preview.workspace_name || $t('OpsWorkspace.Personal')
      }}</el-descriptions-item>
      <el-descriptions-item :label="$t('Job')">
        {{
          preview.versions.template
            ? 'v' + preview.versions.template
            : preview.draft
              ? $t('OpsRevision.Draft')
              : '—'
        }}
        <el-tag :type="preview.check ? 'info' : 'warning'">
          {{ preview.check ? $t('OpsRunOptions.DryRun') : $t('OpsRunOptions.LiveRun') }}
        </el-tag>
      </el-descriptions-item>
      <el-descriptions-item
        v-if="preview.versions.project || preview.versions.script"
        :label="
          $t(preview.versions.script ? 'OpsRevision.Fields.script' : 'OpsRevision.Fields.project')
        "
      >
        v{{ preview.versions.project || preview.versions.script }}
      </el-descriptions-item>
      <el-descriptions-item :label="$t('OpsInventory.Targets')">
        {{ preview.inventory || $t('OpsInventory.InlineTargets') }}
        <span v-if="preview.versions.inventory"> · v{{ preview.versions.inventory }}</span>
      </el-descriptions-item>
      <el-descriptions-item :label="$t('OpsInventory.ExecutionAccount')">
        <el-tag v-for="(count, account) in preview.accounts" :key="account"
          >{{ account }} × {{ count }}</el-tag
        >
      </el-descriptions-item>
    </el-descriptions>
    <el-alert
      v-if="!preview.runnable && !preview.required_error"
      :closable="false"
      type="warning"
      :title="$t('OpsRunOptions.NoRunnable')"
    />
    <TargetsPreview :preview="preview" />
  </Dialog>
</template>
<script setup>
import Dialog from '@/components/Dialog'
import TargetsPreview from '../Inventory/components/TargetsPreview.vue'
defineProps({ preview: { type: Object, required: true } })
defineEmits(['confirm', 'cancel'])
</script>
<style scoped>
.run-summary {
  margin-block: 12px;
  overflow-wrap: anywhere;
}
.el-tag {
  margin: 2px 4px 2px 0;
}
</style>
