<template>
  <div class="card">
    <div class="card-content">
      <div class="title">
        <Title :config="config" />
      </div>
      <div class="sub">{{ config.subTitle }}</div>
      <slot class="custom">
        <div>
          <template v-if="config.route">
            <router-link :to="config.route">
              <div class="num">{{ config.total }}</div>
            </router-link>
          </template>
          <template v-else>
            <div class="num">{{ config.total }}</div>
          </template>
        </div>
        <div class="add">
          <span class="add-num">
            <span>{{ $tc('WeekAdd') }}</span>
            <span :class="{ increase: config.weekAdd > 0 }" class="add-num__value">{{
              config.weekAdd
            }}</span>
          </span>
          <span class="add-icon">
            <svg-icon v-if="config.icon" :icon-class="config.icon" class="font" />
          </span>
        </div>
      </slot>
    </div>
    <div class="ring">
      <RingChart :config="config" />
    </div>
  </div>
</template>

<script>
import Title from './Title.vue'
import RingChart from './RingChart'

export default {
  components: {
    Title,
    RingChart
  },
  props: {
    config: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {}
  }
}
</script>

<style lang="scss" scoped>
.card {
  width: 100%;
  padding: 20px;
  background-color: var(--panel-background-color);

  .card-content {
    padding-bottom: 16px;
    border-bottom: 1px solid var(--color-border);

    .title,
    .num {
      color: var(--color-text-primary);
    }

    .title {
      margin-bottom: 12px;
    }

    .num {
      font-weight: 500;
      font-size: 32px;
      line-height: 40px;
      margin-bottom: 4px;
    }

    .sub,
    .add {
      color: var(--color-icon-primary);
    }

    .sub {
      font-weight: 400;
      font-size: 12px;
      line-height: 20px;
      margin-bottom: 4px;
    }

    .add {
      display: flex;
      justify-content: space-between;
    }

    // The label and the count sit side by side, so no locale needs a colon.
    .add-num {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
    }

    .add-num__value {
      font-size: 14px;
    }
  }

  .custom {
    display: flex;
    justify-content: space-between;
    font-weight: 500;
    font-size: 32px;
    padding-bottom: 18px;
  }

  .ring {
    padding: 26px 0 10px;

    & :deep(.echarts) {
      width: 100% !important;
      height: 278px !important;
    }
  }

  .font {
    font-size: 18px;
  }

  .increase {
    color: var(--color-primary);
  }
}
</style>
