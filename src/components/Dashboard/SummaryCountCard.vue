<template>
  <div class="box">
    <div style="margin-bottom: 12px">
      <Title :config="config" />
    </div>
    <div class="content">
      <SummaryCard
        v-for="item of items"
        :key="item.title"
        :title="item.title"
        class="summary-card"
        v-bind="item.body"
      />
    </div>
  </div>
</template>

<script>
import Title from './Title.vue'
import SummaryCard from '@/components/Cards/SummaryCard'

export default {
  components: { Title, SummaryCard },
  props: {
    config: {
      type: Object,
      default: () => {
        return {
          title: '',
          tip: ''
        }
      }
    },
    items: {
      type: Array,
      default: () => []
    }
  },
  data() {
    return {}
  }
}
</script>

<style lang="scss" scoped>
.box {
  padding: 20px;
  background: var(--panel-background-color);

  .content {
    display: flex;
    justify-content: space-between;
    padding: 0;

    @media (max-width: 560px) {
      :deep(.summary-header) {
        min-height: 36px;
        white-space: normal;
        overflow-wrap: anywhere;
      }
    }

    .summary-card {
      flex: 1;
      min-width: 0;
      padding-inline: 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-left: 1px solid var(--color-border);

      &:last-child {
        padding-right: 0;
      }

      &:first-child {
        padding-left: 0;
        border-left: none;
      }
    }
  }
}
</style>
