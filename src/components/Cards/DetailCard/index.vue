<template>
  <IBox :fa="fa" :title="title">
    <el-form
      :label-width="labelWidth"
      class="content detail-card"
      label-position="left"
      @submit.prevent
    >
      <template v-for="item in items">
        <div
          v-if="item.has !== false"
          :key="item.key"
          :class="[item.class, { 'has-children': item.children?.length }]"
          :label="item.key"
          class="el-form-item"
        >
          <span class="el-form-item__label"> {{ formateLabel(item.key) }}</span>
          <div class="item-value el-form-item__content">
            <component
              v-bind="{ ...item }"
              :is="item.component"
              v-if="item.component"
              :item="item"
            />
            <ItemValue v-bind="item" v-else :item="item" :value="item.value" />
            <div v-if="item.children?.length" class="detail-children">
              <div
                v-for="child in item.children"
                :key="child.name || child.key"
                class="detail-child"
              >
                <span class="detail-child-label">{{ formateLabel(child.key) }}</span>
                <div class="detail-child-value">
                  <component
                    v-bind="child"
                    :is="child.component"
                    v-if="child.component"
                    :item="child"
                  />
                  <ItemValue v-bind="child" v-else :item="child" :value="child.value" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </el-form>
  </IBox>
</template>

<script>
import IBox from '@/components/Common/IBox/index.vue'
import ItemValue from './ItemValue.vue'

export default {
  name: 'DetailCard',
  components: { IBox, ItemValue },
  props: {
    title: {
      type: String,
      default() {
        return 'BasicInfo'
      }
    },
    fa: {
      type: String,
      default: 'fa-solid fa-circle-info'
    },
    items: {
      type: Array,
      default: () => []
    },
    align: {
      type: String,
      default: 'left'
    },
    labelWidth: {
      type: String,
      default: '120px'
    }
  },
  data() {
    return {
      iItems: this.items.filter((item) => {
        return !Object.prototype.hasOwnProperty.call(item, 'has') || item.has === true
      })
    }
  },
  methods: {
    formateLabel(label) {
      if (!label) {
        return label
      }
      return label.replace(' amount', '').replace('数量', '')
    }
  }
}
</script>

<style lang="scss" scoped>
.el-card__body {
  padding: 20px 40px;
}

.content {
  container: detail-card / inline-size;
  font-size: 13px;
  line-height: 2;

  :deep(.el-form-item) {
    border-bottom: 1px dashed var(--el-border-color-lighter, #ebeef5);
    padding: 1px 0;
    margin-bottom: 0;
    display: flex;
    align-items: center;
    //text-align: end;
    line-height: 32px;
    min-height: 32px;

    &.has-children {
      align-items: flex-start;

      .el-form-item__content {
        display: block;
      }
    }

    &:last-child {
      //border-bottom: none;
    }

    &.array-item {
      border-bottom: none;

      :deep(.el-form-item__content) {
        border-bottom: 1px dashed var(--el-border-color-lighter, #ebeef5);
      }

      :deep(.el-form-item__label:last-child) {
        border: 1px dashed var(--el-border-color-lighter, #ebeef5);
      }
    }

    .el-form-item__label {
      //padding-right: 8%;
      overflow: hidden;
      color: var(--color-icon-primary);
      font-size: 12px;
      line-height: 1.5;
      font-weight: 400;
      width: min(33%, 164px);
      height: auto;
      min-width: min(120px, 35%);
      padding: 5px 8px 5px 0;
      overflow-wrap: anywhere;

      span {
        display: inline-block;
        //line-height: 1.1;
      }
    }

    .el-form-item__content {
      color: var(--color-text-primary);
      font-size: 13px;
      line-height: 1.5;
      flex: 1 1 0;
      min-width: 0;
      overflow-wrap: anywhere;
      padding: 5px 0;
    }

    :deep(.el-tag--small) {
      margin-right: 3px;
    }
  }

  .detail-children {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 0 4px;
  }

  .detail-child {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .detail-child-label {
    color: var(--color-icon-primary);
    font-size: 12px;
  }

  .detail-child-value {
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }

  // Below 480px a side label would leave the value about 300px or less, so labels sit above.
  @container detail-card (max-width: 480px) {
    // Without a label column, colour and spacing tell the label from its value: a muted
    // label sits tight on its value, with more room between rows. A heavier value would
    // look uneven, since 500 is subtle in Open Sans but bold in the CJK fallback font.
    :deep(.el-form-item) {
      flex-direction: column;
      align-items: stretch;
      padding: 8px 0;

      // Element Plus gives both parts a 30px row height, which doubles each stacked row.
      .el-form-item__label {
        width: auto;
        min-width: 0;
        min-height: 0;
        padding: 0;
        color: var(--color-text-secondary);
      }

      // The side layout's zero flex basis would collapse the value to nothing in a column.
      .el-form-item__content {
        flex: none;
        min-height: 0;
        padding: 2px 0 0;
      }
    }
  }

  .item-value {
    :deep(span) {
      //display: -webkit-box;
      overflow: hidden;
      text-overflow: ellipsis;
      word-break: break-word;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      vertical-align: middle;
    }
  }
}
</style>
