<template>
  <div class="quick-action">
    <div class="quick-action__label">
      {{ getActionTitle(action) }}
      <el-tooltip
        v-if="action.attrs.showTip"
        :content="$tooltipText(action.attrs.tip)"
        effect="dark"
      >
        <i class="fa fa-question-circle-o" />
      </el-tooltip>
    </div>
    <div class="quick-action__control" v-button-tooltip="iType === 'el-button' && label">
      <component
        v-bind="action.attrs"
        :is="iType"
        v-model="action.attrs.model"
        :title="iType === 'el-button' ? undefined : label"
        :aria-label="
          action.attrs.ariaLabel || [getActionTitle(action), label].filter(Boolean).join(' · ')
        "
        :type="controlType"
        :plain="controlPlain"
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

const ACTION_COMPONENTS = new Map([
  ['switch', 'Switcher'],
  ['switcher', 'Switcher'],
  ['select2', 'Select2'],
  ['updateSelect', 'UpdateSelect']
])

function getActionComponent(type) {
  return ACTION_COMPONENTS.get(type) || 'el-button'
}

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
      return getActionComponent(this.action.type)
    },
    // Quick-update rows sit in a dense column, so a primary button only gets the tinted
    // fill when the action opts in with `emphasis`; other primary actions stay neutral.
    isMutedPrimary() {
      const { type, emphasis } = this.action.attrs
      return getActionComponent(this.action.type) === 'el-button' && type === 'primary' && !emphasis
    },
    controlType() {
      return this.isMutedPrimary ? 'default' : this.action.attrs.type
    },
    controlPlain() {
      const { type, plain } = this.action.attrs
      if (this.isMutedPrimary) return false
      return plain ?? (getActionComponent(this.action.type) === 'el-button' && type === 'primary')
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
      max-width: 100%;
      padding: 2px 8px;
      min-height: 24px;
      height: auto;
      font-size: 12px;
      line-height: 1.4;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
}
</style>
