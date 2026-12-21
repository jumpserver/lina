<template>
  <div>
    <div
      v-for="(command, index) in iValue"
      :key="index"
      :prop="'iValue.' + index + '.value'"
      class="command-item"
    >
      <el-input v-model="iValue[index]" size="small">
        <template #prepend> {{ inputTitle + ' ' + (index + 1) }}</template>
      </el-input>
      <div class="input-button">
        <el-button
          :disabled="deleteDisabled()"
          icon="Minus"
          size="small"
          style="flex-shrink: 0"
          type="danger"
          @click="handleDelete(index)"
        />
        <el-button
          v-if="index === iValue.length - 1"
          icon="Plus"
          size="small"
          style="flex-shrink: 0"
          type="primary"
          @click="handleAdd()"
        />
      </div>
    </div>
  </div>
</template>

<script>
export default {
  // 避免 DataForm 的 input/change 监听落到根 div，被内部输入框冒泡的原生事件触发
  inheritAttrs: false,
  props: {
    value: {
      type: Array,
      default: () => ['']
    },
    inputTitle: {
      type: String,
      default: () => ''
    }
  },
  emits: ['input'],
  data() {
    return {
      iValue: ['']
    }
  },
  watch: {
    iValue: {
      handler(v) {
        this.$emit('input', Array.from(v))
      },
      // Vue 3 中数组的 push/splice/下标赋值需要 deep 才能触发
      deep: true
    }
  },
  created() {
    this.iValue = Array.from(this.value)
  },
  methods: {
    handleDelete(index) {
      if (index >= 0 && index < this.iValue.length) {
        this.iValue.splice(index, 1)
      }
    },
    handleAdd() {
      this.iValue.push('')
    },
    deleteDisabled() {
      return this.iValue.length <= 1
    }
  }
}
</script>

<style lang="scss" scoped>
.el-input {
  width: 85%;
}
.command-item {
  display: flex;
  margin: 5px 0;
}
.input-button {
  margin-top: 2px;
  display: flex;
  margin-left: 20px;
}
.input-button :deep(.el-button.el-button--small) {
  height: 25px;
  padding: 5px;
}
.el-input-group__append .el-button {
  font-size: 14px;
  color: #1a1a1a;
  padding: 9px 20px;
}
</style>
