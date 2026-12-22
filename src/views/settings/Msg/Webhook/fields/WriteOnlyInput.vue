<template>
  <div class="webhook-write-only">
    <template v-if="keeping">
      <span class="webhook-write-only__saved">{{ savedText }}</span>
      <el-button :disabled="disabled" link type="primary" @click="startEditing">
        {{ $t('Update') }}
      </el-button>
    </template>
    <template v-else>
      <el-input
        :disabled="disabled"
        :model-value="value || ''"
        :placeholder="placeholder"
        :show-password="password"
        :type="password ? 'password' : 'text'"
        autocomplete="new-password"
        class="webhook-write-only__input"
        @update:model-value="$emit('input', $event)"
      />
      <el-button v-if="saved" :disabled="disabled" link @click="$emit('input', null)">
        {{ $t('Cancel') }}
      </el-button>
    </template>
  </div>
</template>

<script>
// A write-only field. `null` keeps the saved value, which the API never returns;
// a string replaces it.
export default {
  name: 'WebhookWriteOnlyInput',
  inheritAttrs: false,
  props: {
    value: {
      type: String,
      default: null
    },
    // A masked preview of the saved value, or true when nothing can be shown.
    saved: {
      type: [String, Boolean],
      default: ''
    },
    password: {
      type: Boolean,
      default: false
    },
    placeholder: {
      type: String,
      default: ''
    },
    disabled: {
      type: Boolean,
      default: false
    }
  },
  emits: ['input'],
  computed: {
    keeping() {
      return Boolean(this.saved) && this.value === null
    },
    savedText() {
      return typeof this.saved === 'string' ? this.saved : this.$t('Webhooks.SavedValue')
    }
  },
  methods: {
    startEditing() {
      this.$emit('input', '')
    }
  }
}
</script>

<style lang="scss" scoped>
.webhook-write-only {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 32px;
}

.webhook-write-only__saved {
  min-width: 0;
  overflow-wrap: anywhere;
}

.webhook-write-only__input {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
