<template>
  <Dialog
    :show-cancel="false"
    :show-confirm="false"
    :title="title"
    :visible="visible"
    class="help-dialog"
    top="1vh"
    width="50%"
    @update:visible="$emit('update:visible', $event)"
  >
    <p>{{ variablesHelpText }}</p>
    <table border="1" class="help-table">
      <tr>
        <th>{{ $tc('Variable') }}</th>
        <th>{{ $tc('Description') }}</th>
        <th>{{ $tc('Example') }}</th>
      </tr>
      <tr v-for="(item, index) in variables" :key="index">
        <td class="item-td">
          <CopyButton class="text-link" :label="item.key" :value="item.key">{{
            item.key
          }}</CopyButton>
        </td>
        <td>
          <span>{{ item.label }}</span>
        </td>
        <td>
          <span>{{ item.example }}</span>
        </td>
      </tr>
    </table>
  </Dialog>
</template>

<script>
import { Dialog } from '@/components'

export default {
  components: {
    Dialog
  },
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    variables: {
      type: Array,
      default: () => []
    },
    variablesHelpText: {
      type: String,
      default() {
        return 'WatermarkVariableHelpText'
      }
    }
  },
  emits: ['update:visible'],
  data() {
    return {
      title: 'BuiltinVariable'
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.help-dialog.dialog .el-dialog__footer) {
  border-top: none;
  padding: 8px;
}

.help-table {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid var(--el-border-color-lighter, #dee2e6);
}

:deep(.help-table th),
:deep(.help-table td) {
  height: 40px;
  padding: 0 8px;
  text-align: left;
}

.item-td {
  position: relative;
}
.item-td .text-link {
  flex-direction: row-reverse;
  color: var(--color-primary);
}
.item-td .text-link::after {
  position: absolute;
  inset: 0;
  content: '';
}
</style>
