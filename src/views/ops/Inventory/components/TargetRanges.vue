<template>
  <div class="target-ranges">
    <div v-for="(row, index) in modelValue" :key="keys[index]" class="target-range">
      <el-select
        :model-value="row.kind"
        :disabled="disabled"
        :aria-label="$t('OpsInventory.TargetSource')"
        @change="update(index, { kind: $event, ids: [] })"
      >
        <el-option v-for="kind in kinds" :key="kind.value" v-bind="kind" />
      </el-select>
      <div class="target-range__picker">
        <TargetPicker
          :key="row.kind"
          :kind="row.kind"
          :model-value="row.ids"
          :disabled="disabled"
          :refs="refs"
          :placeholder="row.kind === 'nodes' ? $t('OpsInventory.NodesPlaceholder') : ''"
          @update:model-value="update(index, { ids: $event })"
        />
      </div>
      <el-input
        :disabled="disabled"
        :model-value="row.account"
        :aria-label="$t('OpsInventory.ExecutionAccount')"
        :placeholder="overrides ? $t('Username') : $t('OpsInventory.OptionalAccount')"
        maxlength="128"
        @update:model-value="update(index, { account: $event })"
      />
      <div v-if="!disabled" class="target-range__actions">
        <el-button
          link
          :aria-label="$t('OpsVariableSet.MoveUp')"
          :disabled="!index"
          @click="move(index, -1)"
        >
          <i class="fa fa-arrow-up" />
        </el-button>
        <el-button
          link
          :aria-label="$t('OpsVariableSet.MoveDown')"
          :disabled="index === modelValue.length - 1"
          @click="move(index, 1)"
        >
          <i class="fa fa-arrow-down" />
        </el-button>
        <el-button link :aria-label="$t('Delete')" @click="remove(index)">
          <i class="fa fa-trash-o" />
        </el-button>
      </div>
      <div v-if="errors['ranges.' + index]" class="target-range__error">
        {{ errors['ranges.' + index] }}
      </div>
    </div>
    <el-button v-if="!disabled" :disabled="modelValue.length >= maxRows" @click="add">
      <i class="fa fa-plus" /> {{ $t('OpsInventory.AddRange') }}
    </el-button>
    <div class="target-ranges__help">
      {{ overrides ? $t('OpsInventory.OverrideHelp') : $t('OpsInventory.RangeHelp') }}
    </div>
    <div v-if="errors.ranges" class="target-range__error">{{ errors.ranges }}</div>
  </div>
</template>
<script>
import { MAX_GROUPS } from '@/utils/jms/targets'
import TargetPicker from './TargetPicker.vue'

export default {
  name: 'TargetRanges',
  components: { TargetPicker },
  props: {
    modelValue: { type: Array, default: () => [] },
    refs: { type: Object, default: () => ({}) },
    errors: { type: Object, default: () => ({}) },
    disabled: Boolean,
    overrides: Boolean
  },
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return {
      keys: [],
      nextKey: 0,
      maxRows: MAX_GROUPS,
      kinds: [
        { value: 'assets', label: this.$t('Assets') },
        { value: 'nodes', label: this.$t('Nodes') },
        { value: 'labels', label: this.$t('Tags') }
      ]
    }
  },
  watch: {
    'modelValue.length': {
      immediate: true,
      handler(length) {
        while (this.keys.length < length) this.keys.push(++this.nextKey)
        this.keys.length = length
      }
    }
  },
  methods: {
    emitRows(rows) {
      this.$emit('update:modelValue', rows)
      this.$emit('change', rows)
    },
    update(index, patch) {
      const rows = [...this.modelValue]
      rows[index] = { ...rows[index], ...patch }
      this.emitRows(rows)
    },
    add() {
      this.emitRows([...this.modelValue, { kind: 'assets', ids: [], account: '' }])
    },
    remove(index) {
      this.keys.splice(index, 1)
      this.emitRows(this.modelValue.filter((_, i) => i !== index))
    },
    move(index, offset) {
      const rows = [...this.modelValue]
      rows.splice(index + offset, 0, rows.splice(index, 1)[0])
      this.keys.splice(index + offset, 0, this.keys.splice(index, 1)[0])
      this.emitRows(rows)
    }
  }
}
</script>
<style lang="scss" scoped>
.target-ranges {
  width: 100%;
  container-type: inline-size;
}
.target-range {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) minmax(120px, 22%) auto;
  gap: 8px;
  align-items: start;
  margin-bottom: 8px;
}
.target-range__picker {
  min-width: 0;
}
.target-range__actions {
  display: flex;
  align-items: center;
  min-height: 24px;
  .el-button + .el-button {
    margin-left: 4px;
  }
}
.target-ranges__help,
.target-range__error {
  margin-top: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}
.target-range__error {
  grid-column: 1 / -1;
  color: var(--el-color-danger);
}
@container (max-width: 520px) {
  .target-range {
    grid-template-columns: 96px minmax(0, 1fr);
    .target-range__actions {
      justify-self: end;
    }
  }
}
</style>
