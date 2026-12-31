<template>
  <IBox :title="$t('OpsExecutionHosts.PlayStages')" class="play-stages">
    <p class="stage-hint">{{ $t('OpsExecutionHosts.StageHint') }}</p>
    <ol
      ref="track"
      class="stage-track"
      tabindex="0"
      :aria-label="$t('OpsExecutionHosts.PlayStages')"
    >
      <li v-for="stage in stages" :key="stage.index" class="stage" :class="'is-' + stage.type">
        <div class="stage-header">
          <span class="stage-number">{{ stage.index }}</span>
          <strong :title="stage.name">{{
            stage.name || $t('Playbook') + ' ' + stage.index
          }}</strong>
        </div>
        <div class="stage-time">
          <span>{{ stage.status }}</span>
          <b>{{ stage.elapsed }}</b>
        </div>
        <div class="stage-summary">{{ stage.summary }}</div>
        <div class="stage-counts">
          <el-tag
            v-for="item in stage.results"
            :key="item.value"
            size="small"
            :type="item.type"
            disable-transitions
          >
            {{ item.label }} {{ item.count }}
          </el-tag>
        </div>
      </li>
    </ol>
    <p v-if="execution.summary.stages_truncated" class="stage-hint">
      {{ $t('OpsExecutionHosts.StageLimit', { count: stages.length }) }}
    </p>
  </IBox>
</template>

<script>
import IBox from '@/components/Common/IBox'
import { playStageRows } from '@/utils/jms/executionHosts'

export default {
  components: { IBox },
  props: { execution: { type: Object, required: true } },
  computed: {
    stages() {
      return playStageRows(this.execution, this.$t)
    }
  },
  watch: {
    'stages.length'() {
      this.$nextTick(this.follow)
    }
  },
  mounted() {
    this.follow()
  },
  methods: {
    follow() {
      const track = this.$refs.track
      if (track && !this.execution.is_finished) track.scrollLeft = track.scrollWidth
    }
  }
}
</script>

<style scoped lang="scss">
.stage-hint,
.stage-summary {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.stage-track {
  display: flex;
  gap: 24px;
  margin: 0;
  padding: 14px 0 6px;
  overflow-x: auto;
  list-style: none;
}
.stage {
  --accent: var(--el-color-success);
  position: relative;
  flex: 1 0 194px;
  max-width: 320px;
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid var(--el-border-color);
  border-top: 3px solid var(--accent);
  border-radius: var(--list-corner-radius, 4px);
  &.is-primary {
    --accent: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }
  &.is-danger {
    --accent: var(--el-color-danger);
  }
  &.is-info {
    --accent: var(--el-color-info);
  }
  &.is-warning {
    --accent: var(--el-color-warning);
  }
  & + &::before {
    content: '';
    position: absolute;
    top: 50%;
    left: -25px;
    width: 24px;
    height: 2px;
    background: var(--el-border-color);
  }
}
.stage-header,
.stage-time,
.stage-counts {
  display: flex;
  align-items: center;
  gap: 8px;
}
.stage-header strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stage-number {
  flex: none;
  min-width: 21px;
  border: 1px solid var(--accent);
  border-radius: 50%;
  font-size: 12px;
  line-height: 21px;
  text-align: center;
}
.stage-time {
  justify-content: space-between;
  margin: 12px 0 5px;
  font-variant-numeric: tabular-nums;
  span {
    color: var(--accent);
  }
}
.stage-counts {
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 10px;
}
</style>
