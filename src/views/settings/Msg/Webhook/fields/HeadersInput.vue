<template>
  <div class="webhook-headers">
    <template v-if="keeping">
      <div class="webhook-headers__saved">
        <span>{{ savedNames.join(', ') }}</span>
        <el-button :disabled="disabled" link type="primary" @click="startEditing">
          {{ $t('Update') }}
        </el-button>
      </div>
    </template>
    <template v-else>
      <div v-for="(row, index) in rows" :key="index" class="webhook-headers__row">
        <el-input
          :aria-label="$t('Webhooks.HeaderName')"
          :disabled="disabled"
          :model-value="row.name"
          :placeholder="$t('Webhooks.HeaderName')"
          class="webhook-headers__name"
          @update:model-value="updateRow(index, 'name', $event)"
        />
        <el-input
          :aria-label="$t('Webhooks.HeaderValue')"
          :disabled="disabled"
          :model-value="row.value"
          :placeholder="$t('Webhooks.HeaderValue')"
          autocomplete="off"
          class="webhook-headers__value"
          @update:model-value="updateRow(index, 'value', $event)"
        />
        <el-button
          :aria-label="$t('Delete')"
          :disabled="disabled"
          icon="Delete"
          link
          @click="removeRow(index)"
        />
      </div>
      <div class="webhook-headers__actions">
        <el-button
          :disabled="disabled || rows.length >= maxHeaders"
          icon="Plus"
          link
          type="primary"
          @click="addRow"
        >
          {{ $t('Add') }}
        </el-button>
        <el-button v-if="savedNames.length" :disabled="disabled" link @click="$emit('input', null)">
          {{ $t('Cancel') }}
        </el-button>
      </div>
    </template>
  </div>
</template>

<script>
// Header values are write-only. `null` keeps the saved headers; an array of
// { name, value } rows replaces all of them.
export default {
  name: 'WebhookHeadersInput',
  inheritAttrs: false,
  props: {
    value: {
      type: Array,
      default: null
    },
    savedNames: {
      type: Array,
      default: () => []
    },
    disabled: {
      type: Boolean,
      default: false
    }
  },
  emits: ['input'],
  data() {
    return { maxHeaders: 32 }
  },
  computed: {
    keeping() {
      return this.savedNames.length > 0 && this.value === null
    },
    rows() {
      return Array.isArray(this.value) ? this.value : []
    }
  },
  methods: {
    startEditing() {
      this.$emit(
        'input',
        this.savedNames.map((name) => ({ name, value: '' }))
      )
    },
    addRow() {
      this.$emit('input', [...this.rows, { name: '', value: '' }])
    },
    removeRow(index) {
      this.$emit(
        'input',
        this.rows.filter((_, i) => i !== index)
      )
    },
    updateRow(index, key, value) {
      this.$emit(
        'input',
        this.rows.map((row, i) => (i === index ? { ...row, [key]: value } : row))
      )
    }
  }
}
</script>

<style lang="scss" scoped>
.webhook-headers {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.webhook-headers__saved,
.webhook-headers__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}

.webhook-headers__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.webhook-headers__name {
  flex: 0 1 40%;
  min-width: 0;
}

.webhook-headers__value {
  flex: 1 1 60%;
  min-width: 0;
}
</style>
