<template>
  <div class="item-info">
    <el-row>
      <el-col v-for="(item, i) of infos" :key="i" :span="12" class="panel-item">
        <small class="item-label">{{ item.title }}</small>
        <h4
          v-button-tooltip.verbatim="item.tooltip"
          class="item-value"
          :tabindex="item.tooltip ? 0 : undefined"
        >
          {{ item.content }}
        </h4>
      </el-col>
    </el-row>
  </div>
</template>

<script>
export default {
  name: 'InfoPanel',
  components: {},
  props: {
    infos: {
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
@mixin textOverflow {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}

.panel-item {
  text-align: start;

  .item-label {
    display: block;
    margin-bottom: 6px;
    line-height: 18px;
  }

  .item-value {
    margin: 0;
    line-height: 1.35;
    white-space: normal;
    word-break: break-word;
    overflow-wrap: anywhere;
  }
}

.panel-label {
}

//
//.panel-item {
//  flex-wrap: nowrap;
//  text-align: left;
//  padding: 3px 0;
//  line-height: 20px;
//
//  .item-label {
//    text-align: left;
//    display: flex;
//    flex: 1;
//    min-width: 110px;
//  }
//
//  .text-info {
//    flex: 2;
//    @include textOverflow;
//  }
//}
//
</style>
