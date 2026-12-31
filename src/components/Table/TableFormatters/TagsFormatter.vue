<template>
  <div class="tag">
    <el-tag
      v-bind="formatterArgs.config"
      v-for="tag of iTags"
      :key="tag"
      :type="getTagType(tag)"
      class="tag-formatter"
      disable-transitions
    >
      <StatusIcon icon="nav-tag" /> {{ tag }}
    </el-tag>
  </div>
</template>

<script>
import BaseFormatter from './base.vue'
import StatusIcon from './StatusIcon.vue'

export default {
  name: 'TagsFormatter',
  extends: BaseFormatter,
  components: { StatusIcon },
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          getTagType(tag) {
            return 'primary'
          },
          getTags(cellValue) {
            return cellValue
          },
          config: {}
        }
      }
    }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    iTags() {
      return this.formatterArgs.getTags(this.cellValue)
    }
  },
  methods: {
    getTagType(tag) {
      return this.formatterArgs.getTagType(tag)
    }
  }
}
</script>

<style lang="scss" scoped>
.tag {
  display: inline-block;
  flex-wrap: wrap;

  & > span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.tag-formatter {
  margin: 2px 0;
}
</style>
