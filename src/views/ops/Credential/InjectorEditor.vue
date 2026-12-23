<template>
  <div class="injector-editor">
    <div v-if="!rows.length" class="injector-editor__empty">
      {{ $t('OpsCredential.NoInjectors') }}
    </div>
    <div v-else class="injector-editor__head">
      <span class="injector-editor__type">{{ $t('OpsCredential.InjectorType') }}</span>
      <span class="injector-editor__name">{{ $t('OpsCredential.InjectorName') }}</span>
      <span class="injector-editor__field">{{ $t('OpsCredential.InjectorField') }}</span>
      <span class="injector-editor__actions" />
    </div>
    <div
      v-for="(row, index) in rows"
      :key="row.key"
      :class="{ 'has-error': rowError(row, index) }"
      class="injector-editor__row"
    >
      <div class="injector-editor__line">
        <el-select
          v-model="row.type"
          :disabled="disabled"
          class="injector-editor__type"
          @change="emitChange"
        >
          <el-option
            v-for="type in types"
            :key="type.value"
            :label="type.label"
            :value="type.value"
          />
        </el-select>
        <el-input
          v-model="row.name"
          :disabled="disabled"
          :placeholder="namePlaceholder(row.type)"
          class="injector-editor__name"
          @input="emitChange"
        >
          <template v-if="!isEnv(row.type)" #prefix>
            <span class="injector-editor__prefix">jms_</span>
          </template>
        </el-input>
        <el-select
          v-model="row.field"
          :disabled="disabled"
          :placeholder="$t('OpsCredential.ChooseField')"
          class="injector-editor__field"
          @change="emitChange"
        >
          <el-option
            v-for="field in fieldOptions"
            :key="field.name"
            :label="field.label"
            :value="field.name"
          />
        </el-select>
        <div class="injector-editor__actions">
          <el-button
            v-if="!disabled"
            :title="$t('Delete')"
            link
            type="danger"
            @click="remove(index)"
          >
            <svg-icon icon-class="action-remove" />
          </el-button>
        </div>
      </div>
      <div v-if="rowError(row, index)" class="injector-editor__error">
        {{ rowError(row, index) }}
      </div>
      <div v-else-if="rowHint(row)" class="injector-editor__hint">{{ rowHint(row) }}</div>
    </div>
    <el-button v-if="!disabled" size="small" @click="add">{{
      $t('OpsCredential.AddInjector')
    }}</el-button>
    <ul class="injector-editor__notes">
      <li>{{ $t('OpsCredential.EnvNote') }}</li>
      <li>{{ $t('OpsCredential.FileNote') }}</li>
      <li>{{ $t('OpsCredential.HiddenWordsNote', { words: hiddenWords.join(', ') }) }}</li>
    </ul>
  </div>
</template>

<script>
import {
  ENV_INJECTOR_TYPES,
  hiddenInPlaybooks,
  INJECTOR_TYPES,
  injectorRowErrors,
  injectorRows,
  PLAYBOOK_HIDDEN_WORDS,
  serializeInjectors
} from '@/utils/jms/credentials'
import { nameErrorMessage } from '@/views/ops/Binding/messages'

let seq = 0
const withKeys = (rows) => rows.map((row) => ({ ...row, key: `i${++seq}` }))

/**
 * How runs receive a credential's fields: environment variables (for Ansible and its
 * plugins), extra vars (for playbooks and commands), or files whose path is given in an
 * environment variable or extra var. The value is the API's `injectors`.
 */
export default {
  name: 'InjectorEditor',
  props: {
    modelValue: { type: Object, default: () => ({}) },
    // Fields the injectors can use: `[{ name, label }]`.
    fields: { type: Array, default: () => [] },
    hiddenWords: { type: Array, default: () => PLAYBOOK_HIDDEN_WORDS },
    disabled: { type: Boolean, default: false }
  },
  // `input` is declared so the form's input listener is not bound to the inner inputs.
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return { rows: withKeys(injectorRows(this.modelValue)), emitted: null }
  },
  computed: {
    types() {
      return INJECTOR_TYPES.map((value) => ({
        value,
        label: this.$t(`OpsCredential.InjectorTypes.${value}`)
      }))
    },
    fieldOptions() {
      return this.fields.map((field) =>
        typeof field === 'string' ? { name: field, label: field } : field
      )
    },
    errors() {
      return injectorRowErrors(
        this.rows,
        this.fieldOptions.map((field) => field.name)
      )
    }
  },
  watch: {
    modelValue(value) {
      if (value === this.emitted) return
      this.rows = withKeys(injectorRows(value))
    }
  },
  methods: {
    isEnv(type) {
      return ENV_INJECTOR_TYPES.includes(type)
    },
    namePlaceholder(type) {
      return this.isEnv(type) ? 'API_TOKEN' : 'api_token'
    },
    rowError(row, index) {
      const code = this.errors[index]
      if (!code) return ''
      // Rows without a name are left out when saving, not errors.
      if (!String(row.name || '').trim()) return ''
      return nameErrorMessage(this, code)
    },
    rowHint(row) {
      const name = String(row.name || '').trim()
      if (!name) return ''
      if (this.isEnv(row.type)) return ''
      const hint = this.$t('OpsCredential.ExtraVarHint', {
        name: name.startsWith('jms_') ? name : `jms_${name}`
      })
      if (hiddenInPlaybooks(name, this.hiddenWords)) {
        return `${hint} ${this.$t('OpsCredential.HiddenInPlaybooks')}`
      }
      return hint
    },
    add() {
      this.rows.push({
        key: `i${++seq}`,
        type: 'env',
        name: '',
        field: this.fieldOptions[0]?.name || ''
      })
      this.emitChange()
    },
    remove(index) {
      this.rows.splice(index, 1)
      this.emitChange()
    },
    // Whether every named row is complete and allowed.
    valid() {
      return Object.entries(this.errors).every(
        ([index]) => !String(this.rows[index].name || '').trim()
      )
    },
    emitChange() {
      const value = serializeInjectors(this.rows)
      // Incomplete rows are not in the value; the form's validator rejects the value.
      Object.defineProperty(value, '__invalid', { value: !this.valid(), enumerable: false })
      this.emitted = value
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.injector-editor {
  width: 100%;
}

.injector-editor__empty {
  color: var(--el-text-color-secondary);
}

.injector-editor__head,
.injector-editor__line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.injector-editor__head {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 20px;
}

.injector-editor__row {
  margin-bottom: 8px;
}

.injector-editor__type {
  flex: 0 0 30%;
}

.injector-editor__name {
  flex: 1;
  min-width: 0;
}

.injector-editor__field {
  flex: 0 0 26%;
}

.injector-editor__actions {
  flex: 0 0 28px;
  text-align: right;
}

.injector-editor__prefix {
  color: var(--el-text-color-placeholder);
}

.injector-editor__error,
.injector-editor__hint {
  font-size: 12px;
  line-height: 18px;
  margin-top: 2px;
}

.injector-editor__error {
  color: var(--el-color-danger);
}

.injector-editor__hint {
  color: var(--el-text-color-secondary);
}

.injector-editor__notes {
  margin: 8px 0 0;
  padding-left: 18px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 20px;
}

// An invalid field marks all of its inputs; only the rows with a problem stay marked.
.injector-editor__row:not(.has-error) :deep(.el-input__wrapper:not(.is-focus)),
.injector-editor__row:not(.has-error) :deep(.el-select__wrapper:not(.is-focused)),
.injector-editor__row:not(.has-error) :deep(.el-textarea__inner:not(:focus)) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
}
</style>
