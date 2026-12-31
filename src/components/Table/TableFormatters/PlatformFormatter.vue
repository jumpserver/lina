<template>
  <span class="platform-td">
    <span class="icon-zone">
      <PlatformIcon :src="icon" class="asset-icon" />
    </span>
    <span class="platform-name">{{ value.name }}</span>
  </span>
</template>

<script>
import BaseFormatter from './base.vue'
import { loadPlatformIcon } from '@/utils/jms/index'
import * as _ from 'lodash-es'

export default {
  name: 'PlatformFormatter',
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          platformAttr: ''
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
    icon() {
      return loadPlatformIcon(
        this.value.name,
        this.value.type?.value || this.value.type,
        this.row.icon_url || this.row.asset?.icon_url || this.value.icon_url
      )
    },
    value() {
      if (!this.formatterArgs.platformAttr) {
        return this.cellValue
      } else {
        return _.get(this.row, this.formatterArgs.platformAttr)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.platform-td {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0.5rem;

  .icon-zone {
    width: 16px;
    height: 16px;
    flex-shrink: 0;

    .asset-icon {
      display: block;
      height: 100%;
      width: 100%;
      object-fit: contain;
    }
  }

  .platform-name {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
