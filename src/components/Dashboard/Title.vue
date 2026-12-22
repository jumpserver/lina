<template>
  <div class="content">
    <span class="title">{{ config.title }}</span>
    <el-tooltip v-if="hasTip" :content="config.tip" :show-after="500" effect="dark" placement="top">
      <i class="fa fa-exclamation-circle icon" />
    </el-tooltip>
  </div>
</template>

<script>
export default {
  props: {
    config: {
      type: Object,
      default: () => ({})
    },
    hasTip: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {}
  }
}
</script>

<style lang="scss" scoped>
.content {
  display: inline-block;
  .title {
    font-weight: 500;
    font-size: 16px;
    color: var(--color-text-primary, #1f2329);
  }
  .icon {
    color: var(--color-help-text, #bbbfc4);
    font-size: 16px;
    cursor: pointer;
  }
  .time {
    font-style: normal;
    font-weight: 400;
    font-size: 10px;
    margin-left: 8px;
    color: var(--color-text-secondary, #8f959e);
  }
}
</style>
