<template>
  <div class="variables-editor">
    <div v-if="!rows.length" class="variables-editor__empty">
      {{ $t('OpsVariableSet.NoVariables') }}
    </div>
    <div v-else class="variables-editor__head">
      <span class="variables-editor__name">{{ $t('OpsVariableSet.VariableName') }}</span>
      <span class="variables-editor__value">{{ $t('OpsVariableSet.Value') }}</span>
      <span v-if="allowSecret" class="variables-editor__secret">
        {{ $t('OpsVariableSet.Secret') }}
      </span>
      <span class="variables-editor__actions" />
    </div>
    <div
      v-for="(row, index) in rows"
      :key="row.key"
      :class="{ 'has-error': rowError(index) }"
      class="variables-editor__row"
    >
      <div class="variables-editor__line">
        <div class="variables-editor__name">
          <el-input
            v-model="row.name"
            :disabled="disabled"
            :placeholder="$t('OpsVariableSet.NamePlaceholder')"
            @input="emitChange"
          >
            <template #prefix><span class="variables-editor__prefix">jms_</span></template>
          </el-input>
        </div>
        <div class="variables-editor__value">
          <template v-if="row.secret && row.stored && !row.replacing">
            <el-tag size="small" type="success" disable-transitions>
              {{ $t('OpsCredential.SecretSet') }}
            </el-tag>
            <el-button v-if="!disabled" link type="primary" @click="replace(row)">
              {{ $t('OpsCredential.Replace') }}
            </el-button>
          </template>
          <template v-else>
            <el-input
              v-model="row.value"
              :disabled="disabled"
              :placeholder="valuePlaceholder(row)"
              :show-password="row.secret"
              :type="row.secret ? 'password' : 'text'"
              autocomplete="new-password"
              @input="emitChange"
            />
            <el-button
              v-if="row.secret && row.stored && !disabled"
              link
              type="info"
              @click="cancelReplace(row)"
            >
              {{ $t('Cancel') }}
            </el-button>
          </template>
        </div>
        <div v-if="allowSecret" class="variables-editor__secret">
          <el-switch v-model="row.secret" :disabled="disabled" @change="onSecretChange(row)" />
        </div>
        <div class="variables-editor__actions">
          <template v-if="!disabled">
            <el-button
              :disabled="index === 0"
              :title="$t('OpsVariableSet.MoveUp')"
              link
              @click="move(index, -1)"
            >
              <i class="fa fa-arrow-up" />
            </el-button>
            <el-button
              :disabled="index === rows.length - 1"
              :title="$t('OpsVariableSet.MoveDown')"
              link
              @click="move(index, 1)"
            >
              <i class="fa fa-arrow-down" />
            </el-button>
            <el-button :title="$t('Delete')" link type="danger" @click="remove(index)">
              <svg-icon icon-class="action-remove" />
            </el-button>
          </template>
        </div>
      </div>
      <div v-if="rowError(index)" class="variables-editor__error">{{ rowError(index) }}</div>
      <div v-else-if="isHidden(row)" class="variables-editor__hint">
        <i class="fa fa-eye-slash" /> {{ $t('OpsCredential.HiddenInPlaybooks') }}
      </div>
    </div>
    <el-button v-if="!disabled" class="variables-editor__add" size="small" @click="add">
      {{ $t('OpsVariableSet.AddVariable') }}
    </el-button>
  </div>
</template>

<script>
import {
  errorsByRow,
  hiddenInPlaybooks,
  moveItem,
  variableRowErrors
} from '@/utils/jms/credentials'
import { nameErrorMessage } from '@/views/ops/Binding/messages'

let seq = 0
const nextKey = () => `v${++seq}`

function toRows(variables) {
  return (Array.isArray(variables) ? variables : []).map((item) => ({
    key: nextKey(),
    name: item?.name ?? '',
    value: item?.secret ? '' : (item?.value ?? ''),
    secret: Boolean(item?.secret),
    // Stored secrets keep their value unless replaced.
    stored: Boolean(item?.secret && item?.stored !== false && item?.name),
    replacing: false
  }))
}

/**
 * The ordered variables of a variable set: name, value and whether it is a secret. Later
 * variable sets of a job win over earlier ones; secrets are never shown again.
 */
export default {
  name: 'VariablesEditor',
  props: {
    modelValue: { type: Array, default: () => [] },
    disabled: { type: Boolean, default: false },
    // Inventories keep vars in their revisions, so they cannot have secrets.
    allowSecret: { type: Boolean, default: true },
    // Server errors of the field: `{ name: message }`, passed by the form.
    errors: { type: [Object, String, Array], default: null }
  },
  // `input` is declared so the form's input listener is not bound to the inner inputs.
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return { rows: toRows(this.modelValue), emitted: null }
  },
  computed: {
    clientErrors() {
      return variableRowErrors(
        this.rows.map((row) => ({ ...row, stored: row.stored && !row.replacing }))
      )
    },
    serverErrors() {
      return errorsByRow(this.rows, this.errors)
    }
  },
  watch: {
    modelValue(value) {
      // Values the form sets (loading an object), not those this editor emitted.
      if (value === this.emitted) return
      this.rows = toRows(value)
    }
  },
  methods: {
    valuePlaceholder(row) {
      if (row.secret && row.stored) return this.$t('OpsCredential.KeepPlaceholder')
      return ''
    },
    rowError(index) {
      const code = this.clientErrors[index]
      if (code) return nameErrorMessage(this, code)
      return this.serverErrors[index] || ''
    },
    isHidden(row) {
      return String(row.name || '').trim() && hiddenInPlaybooks(row.name)
    },
    add() {
      this.rows.push({
        key: nextKey(),
        name: '',
        value: '',
        secret: false,
        stored: false,
        replacing: false
      })
      this.emitChange()
    },
    remove(index) {
      this.rows.splice(index, 1)
      this.emitChange()
    },
    move(index, offset) {
      this.rows = moveItem(this.rows, index, offset)
      this.emitChange()
    },
    replace(row) {
      row.replacing = true
      row.value = ''
      this.emitChange()
    },
    cancelReplace(row) {
      row.replacing = false
      row.value = ''
      this.emitChange()
    },
    onSecretChange(row) {
      // A variable that becomes secret needs a value; one that stops being secret shows none.
      if (!row.secret) row.stored = false
      row.value = ''
      this.emitChange()
    },
    emitChange() {
      // `stored` marks secrets kept on the server; the form drops it before saving.
      const value = this.rows.map((row) => ({
        name: row.name,
        value: row.value,
        secret: row.secret,
        stored: row.stored && !row.replacing
      }))
      this.emitted = value
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.variables-editor {
  width: 100%;
}

.variables-editor__empty,
.variables-editor__head {
  line-height: 30px;
}

.variables-editor__empty {
  color: var(--el-text-color-secondary);
}

.variables-editor__head,
.variables-editor__line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.variables-editor__head {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.variables-editor__row {
  margin-bottom: 8px;
}

.variables-editor__name {
  flex: 0 0 34%;
}

.variables-editor__value {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.variables-editor__secret {
  flex: 0 0 48px;
  text-align: center;
}

.variables-editor__actions {
  display: flex;
  flex: 0 0 96px;
  justify-content: flex-end;

  .el-button + .el-button {
    margin-left: 4px;
  }
}

.variables-editor__prefix {
  color: var(--el-text-color-placeholder);
}

.variables-editor__error,
.variables-editor__hint {
  font-size: 12px;
  line-height: 18px;
  margin-top: 2px;
}

.variables-editor__error {
  color: var(--el-color-danger);
}

.variables-editor__hint {
  color: var(--el-color-warning);
}

// An invalid field marks all of its inputs; only the rows with a problem stay marked.
.variables-editor__row:not(.has-error) :deep(.el-input__wrapper:not(.is-focus)),
.variables-editor__row:not(.has-error) :deep(.el-select__wrapper:not(.is-focused)),
.variables-editor__row:not(.has-error) :deep(.el-textarea__inner:not(:focus)) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
}
</style>
