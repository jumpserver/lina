<template>
  <IBox v-bind="$attrs" :title="title" fa="fa-info-circle">
    <div class="quick-actions">
      <p v-if="labels.length === 0">{{ $t('Nothing') }}</p>
      <template v-else>
        <ILabel
          v-for="item in labels"
          :key="item.id || item.name + ':' + item.value"
          class="tag"
          :label="item"
        />
      </template>
    </div>
  </IBox>
</template>

<script>
import ILabel from '@/components/Widgets/ILabel'
import IBox from '@/components/Common/IBox'

export default {
  name: '',
  components: {
    IBox,
    ILabel
  },
  props: {
    title: {
      type: String,
      default() {
        return 'Tags'
      }
    },
    labels: {
      type: Array,
      default() {
        return []
      }
    }
  },
  data() {
    return {}
  }
}
</script>

<style lang="scss" scoped>
.tag {
  margin-right: 4px;
  margin-bottom: 4px;
}
</style>
