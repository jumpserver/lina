<template>
  <div>
    <slot name="globalNotification">
      <SqlQueryTip v-if="debug" />
      <LicenseRelatedTip v-else />
      <PasswordExpireTip />
    </slot>
    <div class="page-heading">
      <el-row :gutter="0" type="flex">
        <div class="page-heading-left">
          <slot
            ><h2>{{ title }}</h2></slot
          >
        </div>
        <div class="page-heading-right">
          <slot name="rightSide" />
        </div>
      </el-row>
    </div>
  </div>
</template>

<script>
import LicenseRelatedTip from './LicenseRelatedTip'
import PasswordExpireTip from './PasswordExpireTip'
import SqlQueryTip from './SqlQueryTip'
import { mapGetters } from 'vuex'
import { IS_DEV } from '@/utils/env'

export default {
  name: 'PageHeading',
  components: {
    LicenseRelatedTip,
    PasswordExpireTip,
    SqlQueryTip
  },
  props: {
    title: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      debug: IS_DEV
    }
  },
  computed: {
    ...mapGetters(['inDrawer'])
  }
}
</script>

<style lang="scss" scoped>
.page-heading {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  height: var(--page-heading-height);
  background-color: var(--page-background-color, #fff);
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));

  .el-row {
    align-items: center;
    flex-wrap: nowrap;
    width: 100%;
    min-width: 0;
    padding: 0 var(--page-inline-padding, 20px);

    .page-heading-left,
    h2 {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      align-items: center;
      font-size: var(--page-heading-font-size);
      font-weight: var(--page-heading-font-weight);
      color: var(--el-text-color-primary);
      color: color-mix(in srgb, var(--color-text-primary) 80%, var(--el-text-color-regular));
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .page-heading-right {
      display: flex;
      flex: none;
      max-width: 100%;
      justify-content: flex-end;
    }
  }
}
</style>
