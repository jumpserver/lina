<template>
  <Dialog
    :visible="true"
    class="job-run-dialog"
    :class="{ 'job-run-options': choosingOptions }"
    :title="$t(choosingOptions ? 'OpsRunOptions.RunWithOptions' : 'RunJob') + ' · ' + preview.name"
    width="680px"
    :show-buttons="!editing || !runnable"
    :disabled-status="busy"
    :close-on-click-modal="false"
    :close-on-press-escape="!busy"
    :show-close="!busy"
    @update:visible="!$event && $emit('cancel')"
  >
    <template #header="{ titleId, titleClass }">
      <h2 :id="titleId" :class="[titleClass, 'run-title']">
        {{ $t(choosingOptions ? 'OpsRunOptions.RunWithOptions' : 'RunJob') }} · {{ preview.name }}
      </h2>
    </template>
    <JobRunOptionsForm
      v-if="choosingOptions"
      ref="optionsForm"
      :preview="preview"
      @submit="$emit('options-change', $event)"
    />
    <label
      v-if="preview.target_group_choices?.length"
      v-show="!choosingOptions"
      class="group-picker"
    >
      <span>{{ $t('OpsInventory.TargetGroup') }}</span>
      <el-select
        :model-value="preview.target_group || ''"
        :empty-values="[null, undefined]"
        :disabled="busy"
        filterable
        @change="$emit('options-change', { target_group: $event })"
      >
        <el-option value="" :label="$t('OpsInventory.AllHosts')" />
        <el-option
          v-for="name in preview.target_group_choices"
          :key="name"
          :label="'@' + name"
          :value="name"
        />
      </el-select>
    </label>
    <el-alert
      v-if="editing && runnable && retry && preview.parameters.some((field) => field.write_only)"
      :title="$t('OpsJobParameters.RetrySecretsTitle')"
      :description="$t('OpsJobParameters.RetrySecretsHelp')"
      type="info"
      :closable="false"
    />
    <VariableSetForm
      v-if="preview.parameters?.length"
      v-show="editing && runnable"
      ref="form"
      :form-data="preview.parameters"
      :metadata="preview.fields"
      @confirm="review"
    />
    <div v-show="!choosingOptions && (!editing || !runnable)">
      <el-alert
        v-if="preview.check"
        :closable="false"
        type="info"
        :title="$t('OpsRunOptions.DryRunHelp')"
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
        <div
          v-if="
            !preview.target_group_choices?.length && (preview.inventory || preview.target_group)
          "
        >
          {{ $t('OpsInventory.TargetGroup') }}
          <b>{{
            preview.target_group ? '@' + preview.target_group : $t('OpsInventory.AllHosts')
          }}</b>
        </div>
        <div v-if="preview.versions.code">
          {{ $t('Command') }}
          <b>v{{ preview.versions.code }}</b>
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
        <div>
          {{ $t('OpsRunOptions.RunWithOptions') }}
          <b>{{ runOptionsText(preview.run_options, $t) }}</b>
        </div>
      </div>
      <el-descriptions v-if="retry || values" :column="1" border class="run-details">
        <el-descriptions-item v-if="retry" :label="$t('OpsExecutionHosts.RunAgain')">
          {{
            $t(retry.scope === 'failed' ? 'OpsExecutionHosts.RetryFailed' : 'OpsInventory.AllHosts')
          }}
          <el-tag v-if="retry.revision === 'latest'">{{ $t('OpsRevision.RetryLatest') }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item v-if="values" :label="$t('OpsJobParameters.Parameters')">
          <div v-for="field in preview.parameters" :key="field.var_name">
            {{ field.label }} ·
            {{
              field.write_only || field.type === 'secret'
                ? '******'
                : formatParameterValue(values[field.var_name], { yes: $t('Yes'), no: $t('No') })
            }}
          </div>
          <el-button link type="primary" @click="editing = true">{{ $t('Edit') }}</el-button>
        </el-descriptions-item>
      </el-descriptions>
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
              {
                name: 'excluded',
                label: $t('OpsRunOptions.Excluded'),
                count: preview.excluded_count
              }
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
    </div>
    <template #footer>
      <div v-if="choosingOptions" class="run-actions">
        <el-button :disabled="busy" @click="choosingOptions = false">{{ $t('Cancel') }}</el-button>
        <el-button :disabled="busy" type="primary" @click="optionsForm.submit()">
          {{ $t('OpsRunOptions.BackToReview') }}
        </el-button>
      </div>
      <div v-else class="run-actions">
        <el-button
          link
          type="primary"
          class="options-link"
          :disabled="busy"
          @click="choosingOptions = true"
        >
          <Icon icon="nav-sliders" class="options-icon" aria-hidden="true" />
          {{ $t('OpsRunOptions.RunWithOptions') }}
        </el-button>
        <span v-if="runnable && preview.excluded_count && !preview.check" class="run-warning">
          <el-icon aria-hidden="true"><WarningFilled /></el-icon>
          {{ $t('OpsRunOptions.RunnableOnly', { count: preview.runnable }) }}
        </span>
        <el-button :disabled="busy" @click="$emit('cancel')">{{ $t('Cancel') }}</el-button>
        <el-button
          v-if="runnable"
          :disabled="busy"
          type="primary"
          @click="$emit('confirm', values)"
        >
          {{ $t(preview.check ? 'OpsRunOptions.DryRun' : 'OpsRunOptions.LiveRun') }}
        </el-button>
      </div>
    </template>
  </Dialog>
</template>
<script setup>
import Dialog from '@/components/Dialog'
import Icon from '@/components/Widgets/Icon/index.vue'
import JobRunOptionsForm from './JobRunOptionsForm.vue'
import TargetsPreview from '../Inventory/components/TargetsPreview.vue'
import { computed, ref, watch } from 'vue'
import VariableSetForm from '@/components/Apps/VariableSetForm'
import { formatParameterValue } from '@/utils/jms/jobParameters'
import { runOptionsText } from '@/utils/jms/runOptions'

const props = defineProps({
  preview: { type: Object, required: true },
  busy: Boolean,
  retry: Object
})
defineEmits(['confirm', 'cancel', 'options-change'])
const optionsForm = ref()
const choosingOptions = ref(false)
const activeTab = ref('hosts')
watch(
  () => props.preview,
  (preview) => {
    choosingOptions.value = false
    activeTab.value = !preview.runnable && preview.excluded_count ? 'excluded' : 'hosts'
  },
  { immediate: true }
)
const form = ref()
const values = ref()
const runnable = computed(() => !!props.preview.runnable && !props.preview.required_error)
const editing = ref(!!props.preview.parameters?.length)
function review(parameters) {
  values.value = parameters
  editing.value = false
}
defineExpose({
  setErrors(errors) {
    editing.value = true
    form.value?.setErrors(errors)
  }
})
</script>
<style lang="scss" scoped>
.group-picker {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  white-space: nowrap;

  .el-select {
    max-width: 320px;
  }
}
.run-details {
  margin-block: 12px;
  overflow-wrap: anywhere;
}

:global(.el-dialog.dialog.job-run-dialog .el-dialog__body) {
  padding: 17px 24px 0;
}
:global(.el-dialog.job-run-options) {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  max-height: 90dvh;
}
:global(.el-dialog.dialog.job-run-options .el-dialog__body) {
  overflow-y: auto;
  padding-bottom: 16px;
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
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;

  .el-button {
    margin: 0;
  }
  .el-button.options-link {
    margin-inline-end: auto;
    padding-inline: 0;
    .options-icon {
      display: inline-flex;
      margin-inline-end: 5px;
      font-size: 14px;
    }
  }
  .run-warning {
    display: flex;
    align-items: center;
    gap: 6px;
    text-align: start;
    color: var(--el-text-color-regular);
    font-size: 13px;
    .el-icon {
      color: var(--el-color-warning);
      font-size: 15px;
    }
  }
}
@media (max-width: 540px) {
  .run-warning {
    order: -1;
    flex-basis: 100%;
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
