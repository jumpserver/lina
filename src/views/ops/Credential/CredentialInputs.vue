<template>
  <div class="credential-inputs">
    <div v-if="!kind" class="credential-inputs__empty">{{ $t('OpsCredential.ChooseKind') }}</div>
    <template v-else>
      <div v-if="kind.help" class="credential-inputs__help credential-inputs__kind-help">
        {{ kind.help }}
      </div>
      <div
        v-for="field in fields"
        :key="field.name"
        :class="{ 'has-error': errorOf(field.name) }"
        class="credential-inputs__field"
      >
        <div class="credential-inputs__label">
          <span v-if="field.required" class="credential-inputs__required">*</span>
          {{ field.label }}
          <span v-if="kind.user_fields" class="credential-inputs__secret-mark">
            {{ $t('OpsVariableSet.Secret') }}
          </span>
        </div>
        <div class="credential-inputs__control">
          <template v-if="state(field) === 'set'">
            <el-tag size="small" type="success" disable-transitions>
              {{ $t('OpsCredential.SecretSet') }}
            </el-tag>
            <template v-if="!disabled">
              <el-button link type="primary" @click="replace(field)">
                {{ $t('OpsCredential.Replace') }}
              </el-button>
              <el-button v-if="!field.required" link type="danger" @click="clear(field)">
                {{ kind.user_fields ? $t('Delete') : $t('OpsCredential.Clear') }}
              </el-button>
            </template>
          </template>
          <template v-else-if="state(field) === 'cleared'">
            <el-tag size="small" type="info" disable-transitions>
              {{ $t('OpsCredential.WillRemove') }}
            </el-tag>
            <el-button link type="primary" @click="keep(field)">{{
              $t('OpsCredential.Undo')
            }}</el-button>
          </template>
          <template v-else>
            <el-input
              v-model="values[field.name]"
              :autosize="field.multiline ? { minRows: 3, maxRows: 10 } : undefined"
              :disabled="disabled"
              :placeholder="placeholder(field)"
              :show-password="field.secret && !field.multiline"
              :type="inputType(field)"
              autocomplete="new-password"
              @input="emitChange"
            />
            <el-button v-if="state(field) === 'replacing'" link type="info" @click="keep(field)">
              {{ $t('Cancel') }}
            </el-button>
          </template>
        </div>
        <div v-if="errorOf(field.name)" class="credential-inputs__error">
          {{ errorOf(field.name) }}
        </div>
      </div>
      <template v-if="kind.user_fields">
        <div
          v-for="(row, index) in added"
          :key="row.key"
          :class="{ 'has-error': addedError(row, index) }"
          class="credential-inputs__field"
        >
          <div class="credential-inputs__line">
            <el-input
              v-model="row.name"
              :disabled="disabled"
              :placeholder="$t('OpsCredential.FieldNamePlaceholder')"
              class="credential-inputs__new-name"
              @input="emitChange"
            />
            <el-input
              v-model="row.value"
              :disabled="disabled"
              :placeholder="$t('OpsCredential.FieldValuePlaceholder')"
              autocomplete="new-password"
              show-password
              type="password"
              @input="emitChange"
            />
            <el-button v-if="!disabled" link type="danger" @click="removeAdded(index)">
              <svg-icon icon-class="action-remove" />
            </el-button>
          </div>
          <div v-if="addedError(row, index)" class="credential-inputs__error">
            {{ addedError(row, index) }}
          </div>
        </div>
        <el-button v-if="!disabled" size="small" @click="addField">
          {{ $t('OpsCredential.AddField') }}
        </el-button>
        <div class="credential-inputs__help">{{ $t('OpsCredential.UserFieldsHelp') }}</div>
      </template>
    </template>
  </div>
</template>

<script>
import {
  credentialFields,
  credentialInputErrors,
  fieldState,
  NAME_RE
} from '@/utils/jms/credentials'

let seq = 0

/**
 * The inputs of a credential: the fields of its kind, or for generic credentials fields
 * of the user's own (all secret). Secret values are write only: stored ones show as set
 * and are kept unless replaced. The value is `{ field: value }`, with `null` for fields
 * to remove; secrets left alone are not in it.
 */
export default {
  name: 'CredentialInputs',
  props: {
    modelValue: { type: Object, default: () => ({}) },
    // The kind's metadata from `credentials/kinds/`.
    kind: { type: Object, default: null },
    // Fields the credential has stored (the API's `inputs_set`).
    set: { type: Array, default: () => [] },
    creating: { type: Boolean, default: true },
    disabled: { type: Boolean, default: false },
    // Server errors by field, passed by the form.
    errors: { type: [Object, String, Array], default: null }
  },
  // `input` is declared so the form's input listener is not bound to the inner inputs.
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return { values: { ...this.modelValue }, added: [], emitted: null }
  },
  computed: {
    fields() {
      if (!this.kind) return []
      return credentialFields(this.kind, this.kind.user_fields ? this.set : [])
    },
    clientErrors() {
      return credentialInputErrors(this.kind, this.emitted || this.values, {
        set: this.set,
        creating: this.creating
      })
    }
  },
  watch: {
    modelValue(value) {
      if (value === this.emitted) return
      this.values = { ...value }
      this.added = []
    }
  },
  methods: {
    state(field) {
      return fieldState(field, this.values, this.set)
    },
    inputType(field) {
      if (field.multiline) return 'textarea'
      return field.secret ? 'password' : 'text'
    },
    placeholder(field) {
      if (this.state(field) === 'replacing') return this.$t('OpsCredential.KeepPlaceholder')
      return field.default || ''
    },
    errorOf(name) {
      const code = this.emitted ? this.clientErrors[name] : ''
      if (code) return this.$t(`OpsCredential.Errors.${code}`)
      const errors = this.errors
      if (errors && typeof errors === 'object' && !Array.isArray(errors) && errors[name]) {
        return String(errors[name])
      }
      return ''
    },
    addedError(row, index) {
      const name = String(row.name || '').trim()
      if (!name) return ''
      if (!NAME_RE.test(name)) return this.$t('OpsCredential.Errors.format')
      const taken = [...this.set, ...this.added.slice(0, index).map((item) => item.name.trim())]
      if (taken.includes(name)) return this.$t('OpsCredential.Errors.duplicate')
      if (!row.value) return this.$t('OpsCredential.Errors.required')
      return this.errorOf(name)
    },
    replace(field) {
      this.values[field.name] = ''
      this.emitChange()
    },
    clear(field) {
      this.values[field.name] = null
      this.emitChange()
    },
    keep(field) {
      delete this.values[field.name]
      this.emitChange()
    },
    addField() {
      this.added.push({ key: `f${++seq}`, name: '', value: '' })
    },
    removeAdded(index) {
      this.added.splice(index, 1)
      this.emitChange()
    },
    emitChange() {
      const value = { ...this.values }
      for (const row of this.added) {
        const name = String(row.name || '').trim()
        if (name && !(name in value)) value[name] = row.value
      }
      this.emitted = value
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.credential-inputs {
  width: 100%;
}

.credential-inputs__empty,
.credential-inputs__help {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.credential-inputs__kind-help {
  margin-bottom: 8px;
}

.credential-inputs__field {
  margin-bottom: 10px;
}

.credential-inputs__label {
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 22px;
}

.credential-inputs__required {
  color: var(--el-color-danger);
}

.credential-inputs__secret-mark {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.credential-inputs__control,
.credential-inputs__line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.credential-inputs__new-name {
  flex: 0 0 36%;
}

.credential-inputs__error {
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 18px;
  margin-top: 2px;
}

// An invalid field marks all of its inputs; only the rows with a problem stay marked.
.credential-inputs__field:not(.has-error) :deep(.el-input__wrapper:not(.is-focus)),
.credential-inputs__field:not(.has-error) :deep(.el-select__wrapper:not(.is-focused)),
.credential-inputs__field:not(.has-error) :deep(.el-textarea__inner:not(:focus)) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
}
</style>
