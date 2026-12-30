<template>
  <Dialog
    :visible="true"
    class="job-run-dialog"
    :title="$t('RunJob') + ' · ' + preview.name"
    width="620px"
    :show-confirm="canRun"
    :confirm-title="preview.check ? 'OpsRunOptions.DryRun' : 'OpsRunOptions.LiveRun'"
    @confirm="$emit('confirm')"
    @cancel="$emit('cancel')"
    @update:visible="!$event && $emit('cancel')"
  >
    <template #header="{ titleId, titleClass }">
      <h2 :id="titleId" :class="[titleClass, 'run-title']">
        {{ $t('RunJob') }} · {{ preview.name }}
        <el-tag v-if="preview.versions.template || preview.draft" type="info" size="small">
          {{
            preview.versions.template ? 'v' + preview.versions.template : $t('OpsRevision.Draft')
          }}
        </el-tag>
      </h2>
    </template>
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
    <div class="run-summary">
      <div>
        {{ $t('Workspace') }}
        <b>{{ preview.workspace_name || $t('OpsWorkspace.Personal') }}</b>
      </div>
      <div>
        {{ $t('OpsInventory.ExecutionTargets') }}
        <b>
          {{ preview.inventory || $t('OpsInventory.InlineTargets') }}
          <template v-if="preview.versions.inventory">
            · v{{ preview.versions.inventory }}</template
          >
        </b>
      </div>
      <div v-if="preview.versions.script">
        {{ $t('OpsRevision.Fields.script') }}
        <b>v{{ preview.versions.script }}</b>
      </div>
      <div v-if="preview.versions.project">
        {{ $t('OpsRevision.Fields.project') }}
        <b>v{{ preview.versions.project }}</b>
      </div>
      <div v-if="preview.truncated || Object.keys(preview.accounts || {}).length > 1">
        {{ $t('OpsInventory.ExecutionAccount') }}
        <b v-for="(count, account) in preview.accounts" :key="account"
          >{{ account }} × {{ count }}</b
        >
      </div>
    </div>
    <el-alert
      v-if="!preview.runnable && !preview.required_error"
      :closable="false"
      type="warning"
      :title="$t('OpsRunOptions.NoRunnable')"
    />
    <div class="run-lists">
      <span class="run-total">{{
        $t('OpsRunOptions.MatchedHosts', { count: preview.total })
      }}</span>
      <el-tabs v-model="activeTab" class="run-tabs">
        <el-tab-pane
          v-for="tab in [
            { name: 'hosts', label: $t('OpsInventory.Runnable'), count: preview.runnable },
            { name: 'excluded', label: $t('OpsRunOptions.Excluded'), count: preview.excluded_count }
          ]"
          :key="tab.name"
          :name="tab.name"
        >
          <template #label>
            {{ tab.label }}<span class="run-count">{{ tab.count }}</span>
          </template>
          <TargetsPreview
            v-if="activeTab === tab.name"
            :preview="preview"
            :host-tab="tab.name"
            class="run-preview"
          >
            <template #host="{ host, source, excluded }">
              <div class="run-host" :class="{ excluded }">
                <el-icon class="host-icon" aria-hidden="true"><Monitor /></el-icon>
                <div class="host-name">
                  <strong>{{ host.name }}</strong>
                  <span v-if="host.required" class="required">{{
                    $t('OpsInventory.RequiredAsset')
                  }}</span>
                  <small v-if="host.address && host.address !== host.name">{{
                    host.address
                  }}</small>
                  <small v-else-if="excluded && source">{{ source }}</small>
                  <small v-if="excluded && host.groups?.length">{{
                    host.groups.map((name) => '@' + name).join(', ')
                  }}</small>
                </div>
                <span v-if="host.account" class="account">
                  <el-icon aria-hidden="true"><User /></el-icon>{{ host.account }}
                </span>
                <span class="source">{{ excluded ? host.error : source }}</span>
              </div>
            </template>
          </TargetsPreview>
        </el-tab-pane>
      </el-tabs>
    </div>
    <template v-if="canRun && preview.excluded_count && !preview.check" #footer>
      <div class="run-actions">
        <span
          ><el-icon aria-hidden="true"><WarningFilled /></el-icon
          >{{ $t('OpsRunOptions.RunnableOnly', { count: preview.runnable }) }}</span
        >
        <el-button @click="$emit('cancel')">{{ $t('Cancel') }}</el-button>
        <el-button type="primary" @click="$emit('confirm')">{{
          $t('OpsRunOptions.LiveRun')
        }}</el-button>
      </div>
    </template>
  </Dialog>
</template>
<script setup>
import { computed, ref } from 'vue'
import Dialog from '@/components/Dialog'
import TargetsPreview from '../Inventory/components/TargetsPreview.vue'

const props = defineProps({ preview: { type: Object, required: true } })
defineEmits(['confirm', 'cancel'])
const canRun = computed(() => !!props.preview.runnable && !props.preview.required_error)
const activeTab = ref(
  !props.preview.runnable && props.preview.excluded_count ? 'excluded' : 'hosts'
)
</script>

<style lang="scss" scoped>
:global(.el-dialog.dialog.job-run-dialog .el-dialog__body) {
  padding: 17px 24px 0;
}
:global(.job-run-dialog .dialog-footer) {
  width: 100%;
}

.run-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
  margin: 0;
  font-size: 17px;
  font-weight: 500;
  overflow-wrap: anywhere;
  .el-tag {
    color: var(--el-text-color-regular);
  }
}
.el-alert {
  margin-bottom: 12px;
  &.el-alert--warning {
    color: color-mix(in srgb, var(--el-color-warning) 45%, var(--el-text-color-primary));
  }
}

.run-summary {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: 17px;
  gap: 8px 32px;
  overflow: hidden;
  line-height: 20px;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
  div {
    position: relative;
  }
  div + div::before {
    content: '';
    position: absolute;
    inset-inline-start: -16px;
    top: 4px;
    height: 12px;
    border-inline-start: 1px solid var(--el-border-color);
  }
  b {
    margin-inline-start: 5px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }
}

.run-lists {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
}
.run-total {
  grid-area: 1 / 2;
  display: flex;
  align-items: center;
  color: var(--el-text-color-regular);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.run-tabs {
  display: contents;
  :deep(.el-tabs__header) {
    grid-area: 1 / 1;
    min-width: 0;
    margin: 0;
  }
  :deep(.el-tabs__item) {
    font-size: 14px;
    padding-inline: 13px;
    height: 40px;
  }
  :deep(.el-tabs__nav-wrap) {
    margin-bottom: 0;
  }
  :deep(.el-tabs__nav-wrap::after) {
    height: 1px;
    background: var(--el-border-color-lighter);
  }
  :deep(.el-tabs__content) {
    grid-column: 1 / -1;
  }
}
.run-count {
  margin-inline-start: 7px;
  padding-inline: 6px;
  font-size: 12px;
  line-height: 18px;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-regular);
  background: var(--el-fill-color);
}
:deep(.is-active) .run-count {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary-dark-2);
}

.run-preview {
  border: 0;
  padding: 0;
  background: transparent;
  max-height: min(45vh, 420px);
  overflow: auto;
  overflow-wrap: anywhere;
  :deep(.targets-preview__hosts),
  :deep(.targets-preview__excluded) {
    margin: 0;
    padding: 0;
    list-style: none;
    li {
      margin: 0;
    }
    li + li {
      border-top: 1px solid var(--el-border-color-lighter);
    }
  }
  :deep(.targets-preview__group-head) {
    padding-block: 12px;
  }
  :deep(.targets-preview__details > .targets-preview__muted) {
    text-align: center;
    padding-block: 29px;
  }
  :deep(.targets-preview__notice),
  :deep(.targets-preview__missing) {
    margin: 12px 0;
  }
}
.run-host {
  display: grid;
  grid-template-columns: 36px 1fr minmax(0, 22%) 18%;
  gap: 12px;
  align-items: center;
  padding-block: 18px 21px;
  line-height: 21px;
  color: var(--el-text-color-primary);

  .host-icon {
    width: 36px;
    height: 36px;
    border-radius: var(--list-corner-radius, 4px);
    background: var(--el-fill-color-light);
    color: var(--el-text-color-regular);
    font-size: 20px;
  }
  strong {
    font-size: 14px;
    font-weight: 600;
  }
  small {
    display: block;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 19px;
  }
  .required {
    margin-inline-start: 6px;
    color: var(--el-color-primary);
  }
  .account {
    display: flex;
    justify-content: end;
    min-width: 0;
    align-items: center;
    gap: 6px;
    .el-icon {
      font-size: 15px;
    }
  }
  .source {
    grid-column: 4;
    text-align: end;
    color: var(--el-text-color-regular);
  }
  &.excluded .source {
    color: color-mix(in srgb, var(--el-color-warning) 52%, var(--el-text-color-primary));
  }
}
.run-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  > span {
    display: flex;
    align-items: center;
    gap: 6px;
    text-align: start;
    color: var(--el-text-color-regular);
    font-size: 13px;
  }
  .el-icon {
    color: var(--el-color-warning);
    font-size: 15px;
  }
  .el-button {
    margin: 0;
  }
}
@media (max-width: 540px) {
  .run-actions > span {
    grid-column: 1 / -1;
  }
  .run-actions .el-button:first-of-type {
    grid-column: 2;
  }
  .run-total {
    grid-area: 1 / 1 / 2 / -1;
    border: 0;
  }
  .run-tabs :deep(.el-tabs__header) {
    grid-area: 2 / 1 / 3 / -1;
  }
  .run-host {
    padding-block: 14px;
    grid-template-columns: 1fr 38%;
    gap: 0 10px;
    .host-icon {
      display: none;
    }
    .host-name {
      grid-row: 1 / 3;
    }
    .source {
      grid-column: 2;
    }
  }
}
</style>
