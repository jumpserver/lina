<template>
  <div class="quick-action">
    <div class="quick-action__label">
      {{ getActionTitle(action) }}
      <el-tooltip
        v-if="action.attrs.showTip"
        :content="action.attrs.tip"
        :show-after="500"
        effect="dark"
      >
        <i class="fa fa-question-circle-o" />
      </el-tooltip>
    </div>
    <div class="quick-action__control">
      <component
        v-bind="action.attrs"
        :is="iType"
        v-model="action.attrs.model"
        :title="label"
        :aria-label="
          action.attrs.ariaLabel || [getActionTitle(action), label].filter(Boolean).join(' · ')
        "
        :plain="action.attrs.plain ?? (iType === 'el-button' && action.attrs.type === 'primary')"
        v-on="callbacks"
      >
        {{ label }}
      </component>
    </div>
  </div>
</template>

<script>
import Switcher from '@/components/Form/FormFields/Switcher.vue'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import UpdateSelect from '@/components/Form/FormFields/UpdateSelect.vue'
import { toSentenceCase } from '@/utils/common/index'

class Action {
  constructor() {
    this.title = ''
    this.type = ''
    this.attrs = {}
    this.callbacks = ''
  }
}

export default {
  name: 'ActionItem',
  components: {
    Switcher,
    Select2,
    UpdateSelect
  },
  props: {
    action: {
      type: [Action, Object],
      default: () => ({ title: '' })
    }
  },
  data() {
    return {
      empty: () => {}
    }
  },
  computed: {
    iType() {
      switch (this.action.type) {
        case 'switch':
          return 'Switcher'
        case 'switcher':
          return 'Switcher'
        case 'select2':
          return 'Select2'
        case 'updateSelect':
          return 'UpdateSelect'
        default:
          return 'el-button'
      }
    },
    label() {
      return this.action.attrs ? this.action.attrs.label : ''
    },
    model() {
      return this.action.attrs ? this.action.attrs.model : ''
    },
    callbacks() {
      const wrappers = {}
      const callbacks = this.action.callbacks || {}
      for (const [event, callback] of Object.entries(callbacks)) {
        wrappers[event] = (e) => callback(e, this.action)
      }
      return wrappers
    }
  },
  methods: {
    getActionTitle(action) {
      return toSentenceCase(action.title)
    }
  }
}
</script>

<style lang="scss" scoped>
.quick-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 38px;
  gap: 12px;
  padding-block: 5px;
  line-height: 1.45;
  font-size: 13px;
  color: var(--el-text-color-regular);

  + .quick-action {
    border-top: 1px solid var(--el-border-color-lighter);
  }

  &__label {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  &__control {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    flex: none;
    max-width: 58%;

    :deep(.el-button) {
      min-width: 60px;
      max-width: 100%;
      padding: 4px 10px;
      min-height: 26px;
      height: auto;
      font-size: 12px;
      line-height: 1.4;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
}
</style>
