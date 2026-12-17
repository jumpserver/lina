<template>
  <el-select
    ref="select"
    class="subscription-rule__delivery"
    popper-class="subscription-channels-menu"
    multiple
    :model-value="selection"
    :disabled="saving"
    :aria-label="label + ' · ' + summary"
    :show-arrow="false"
    :offset="4"
    :fit-input-width="true"
    @change="updateDraft"
    @visible-change="onVisibleChange"
  >
    <template #tag>
      <span class="subscription-channels__summary">{{ summary }}</span>
    </template>
    <el-option
      v-for="channel in channels"
      :key="channel.name"
      :value="channel.name"
      :label="channel.name_display"
      :disabled="channel.name === 'site_msg'"
    >
      <span class="subscription-channel__check" aria-hidden="true">
        <el-icon v-if="selection.includes(channel.name)"><Check /></el-icon>
      </span>
      {{ channel.name_display }}
    </el-option>
  </el-select>
</template>

<script>
export default {
  name: 'SubscriptionChannels',
  props: {
    channels: { type: Array, required: true },
    selected: { type: Array, required: true },
    label: { type: String, required: true },
    saving: Boolean
  },
  emits: ['change'],
  data() {
    return { draft: null }
  },
  computed: {
    selectedNames() {
      return this.channels
        .filter(({ name }) => name === 'site_msg' || this.selected.includes(name))
        .map(({ name }) => name)
    },
    selection() {
      return this.draft ?? this.selectedNames
    },
    summary() {
      return this.channels
        .filter(({ name }) => this.selection.includes(name))
        .map(({ name_display }) => name_display)
        .join(' | ')
    }
  },
  deactivated() {
    this.$refs.select?.blur()
    this.commitDraft()
  },
  beforeUnmount() {
    this.commitDraft()
  },
  methods: {
    onVisibleChange(open) {
      if (open) this.draft = [...this.selectedNames]
      else this.commitDraft()
    },
    updateDraft(names) {
      if (this.draft !== null) this.draft = names
    },
    commitDraft() {
      const draft = this.draft
      if (draft === null) return
      this.draft = null
      if (
        this.channels.some(({ name }) => draft.includes(name) !== this.selectedNames.includes(name))
      ) {
        this.$emit('change', draft)
      }
    }
  }
}
</script>

<style scoped lang="scss">
.subscription-rule__delivery {
  --channel-inline-padding: min(8px, calc(var(--subscription-cell-padding) - 1px));
  width: 100%;
  max-width: 480px;
  /* Align the selected text to the column heading inside the field's border and padding. */
  margin-inline-start: calc(-1px - var(--channel-inline-padding));
}

.subscription-rule__delivery :deep(.el-select__wrapper) {
  min-height: var(--subscription-control-height);
  padding: 3px var(--channel-inline-padding);
  border: 1px solid transparent;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  box-shadow: none;

  &:hover {
    border-color: var(--el-border-color);
    background: var(--el-bg-color);
  }

  &.is-focused {
    border-color: var(--el-color-primary);
    background: var(--el-bg-color);
  }
}

.subscription-rule__delivery :deep(.el-select__selection) {
  margin: 0;
}

.subscription-channels__summary {
  white-space: normal;
  overflow-wrap: anywhere;
  color: var(--subscription-value-color);
  font-size: var(--subscription-value-size);
  line-height: 1.5;
}
</style>

<style lang="scss">
.el-popper.subscription-channels-menu {
  border-radius: 8px;
}

.subscription-channels-menu .el-select-dropdown {
  max-width: 480px;
}

.subscription-channels-menu .el-select-dropdown.is-multiple .el-select-dropdown__item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: auto;
  min-height: 32px;
  margin-inline: 4px;
  padding: 5px 8px;
  border-radius: 4px;
  font-weight: 400;
  line-height: 1.5;
  white-space: normal;
  overflow-wrap: anywhere;

  &.is-selected::after {
    display: none;
  }

  &:not(.is-disabled) {
    color: var(--el-text-color-regular);
  }

  .subscription-channel__check {
    display: inline-flex;
    flex: 0 0 15px;
    align-items: center;
    justify-content: center;
    height: 15px;
    border: 1px solid var(--el-border-color);
    border-radius: 4px;
    background: var(--el-bg-color);
    color: var(--el-color-white);
    font-size: 12px;
  }

  &.is-selected .subscription-channel__check {
    border-color: var(--el-color-primary);
    background: var(--el-color-primary);
  }

  &.is-disabled .subscription-channel__check {
    border-color: var(--el-text-color-placeholder);
    background: var(--el-text-color-placeholder);
  }
}
</style>
