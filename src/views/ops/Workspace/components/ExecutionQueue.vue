<template>
  <div class="execution-queue">
    <div class="queue-link" :class="{ 'has-count': total && !collapsed }">
      <SidebarMenuLink
        :to="history('queue')"
        menu-index="ExecutionQueue"
        icon="nav-activity"
        :label="$t('OpsJobConsole.ExecutionQueue')"
        :collapse="collapsed"
        :aria-current="active ? 'page' : undefined"
      />
      <button
        v-if="total && !collapsed"
        class="queue-toggle"
        type="button"
        :aria-expanded="showGroups"
        :aria-label="$t('OpsJobConsole.ExecutionQueue') + ' ' + total"
        @click="showGroups = !showGroups"
      >
        <span class="count">{{ total }}</span>
        <TreeChevron class="chevron" />
      </button>
      <span v-else-if="total" class="queue-dot" />
    </div>
    <div v-if="showGroups && !collapsed && groups.length" class="queue-details">
      <div v-for="group in groups" :key="group.phase" class="queue-group">
        <div class="queue-header">
          <button
            type="button"
            class="toggle"
            :aria-expanded="expanded[group.phase]"
            @click="expanded[group.phase] = !expanded[group.phase]"
          >
            <TreeChevron class="chevron" />
            <span>{{ group.label }}</span>
            <span class="count">{{ group.count }}</span>
          </button>
          <router-link class="all" :to="history(group.phase)">{{
            $t('OpsWorkspace.ViewAll')
          }}</router-link>
        </div>
        <template v-if="expanded[group.phase]">
          <div v-for="row in group.items" :key="row.id" class="queue-row">
            <button
              class="log"
              type="button"
              :disabled="!row.task_id"
              :title="$hideButtonTooltips ? undefined : label(row)"
              @click="openTaskPage(row.task_id)"
            >
              <span class="name">{{ label(row) }}</span>
              <span class="elapsed">{{
                elapsed(group.queued ? row.queue_time : row.time_cost)
              }}</span>
            </button>
            <button
              v-if="row.can_stop"
              class="stop"
              type="button"
              :aria-label="group.action + ' · ' + label(row)"
              :title="$hideButtonTooltips ? undefined : group.action"
              @click="stop(row, group.queued)"
            >
              <el-icon><Close v-if="group.queued" /><CircleClose v-else /></el-icon>
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script>
import SidebarMenuLink from '@/layout/components/NavLeft/SidebarMenuLink.vue'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import { openTaskPage } from '@/utils/jms'
import { rowWorkspace, workspacePageLocation } from '@/utils/jms/opsWorkspace'
import { executionQueue, queueRefresh, stopExecution } from '../../Execution/queue'

export default {
  components: { TreeChevron, SidebarMenuLink },
  props: { joined: Boolean, collapsed: Boolean, active: Boolean },
  data() {
    return { showGroups: false, expanded: { queued: true, running: true } }
  },
  computed: {
    scope() {
      const org = this.$store.state.opsWorkspace.orgId
      const workspace = this.joined ? 'joined' : this.$store.getters['opsWorkspace/currentRef']
      return [org, workspace, queueRefresh.value].join('/')
    },
    total() {
      return this.groups.reduce((sum, group) => sum + group.count, 0)
    },
    groups() {
      const data = executionQueue.value
      return ['queued', 'running']
        .filter((phase) => data?.[phase]?.count)
        .map((phase) => ({
          ...data[phase],
          phase,
          queued: phase === 'queued',
          label: phase === 'queued' ? this.$t('Queued') : this.$t('Running'),
          action: phase === 'queued' ? this.$t('TaskMonitorRevoke') : this.$t('StopJob')
        }))
    }
  },
  watch: {
    scope: 'restart'
  },
  mounted() {
    document.addEventListener('visibilitychange', this.restart)
    this.restart()
  },
  beforeUnmount() {
    document.removeEventListener('visibilitychange', this.restart)
    this.clear()
  },
  methods: {
    elapsed(value) {
      const seconds = Math.floor(value)
      if (seconds < 60) return seconds + 's'
      if (seconds < 3600) return Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'
      return Math.floor(seconds / 3600) + 'h ' + (Math.floor(seconds / 60) % 60) + 'm'
    },
    openTaskPage,
    label(row) {
      const name = row.name || row.id.slice(0, 8)
      const space = this.joined && rowWorkspace(this, row)
      return space?.name ? space.name + ' / ' + name : name
    },
    history(phase) {
      const location = this.joined
        ? { name: 'AllExecutions', query: { oid: this.$route.query.oid } }
        : workspacePageLocation(this, 'Execution')
      location.query.tab = phase
      return location
    },
    stop(row, queued) {
      return stopExecution(this, row, queued)
    },
    clear() {
      clearTimeout(this.timer)
      this.controller?.abort()
      executionQueue.value = null
    },
    restart() {
      this.clear()
      if (!document.hidden) this.load()
    },
    async load() {
      const controller = new AbortController()
      this.controller = controller
      try {
        const data = await this.$axios.get('/api/v1/ops/job-executions/queue/', {
          params: this.joined ? { workspace_scope: 'joined' } : {},
          signal: controller.signal,
          disableFlashErrorMsg: true
        })
        if (!controller.signal.aborted) executionQueue.value = data
      } catch {
        if (!controller.signal.aborted) executionQueue.value = null
      } finally {
        if (!controller.signal.aborted) this.timer = setTimeout(this.load, 5000)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.execution-queue {
  flex: none;
  color: var(--menu-text);
  .queue-link {
    position: relative;
    &.has-count :deep(.el-menu-item) {
      padding-inline-end: 68px;
    }
  }
  .queue-toggle,
  .queue-dot {
    position: absolute;
    z-index: 3;
    inset-inline-end: 10px;
    top: 50%;
    transform: translateY(-50%);
  }
  .queue-dot {
    pointer-events: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-color-primary);
  }
  .queue-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    .count {
      padding: 0 6px;
      border-radius: 10px;
      line-height: 18px;
      font-size: 12px;
      color: var(--el-color-white);
      background: var(--el-color-primary);
    }
    .chevron {
      width: 7px;
      height: 7px;
    }
    &[aria-expanded='true'] .chevron {
      transform: rotate(90deg);
    }
  }
  .queue-details {
    max-height: 32dvh;
    overflow-y: auto;
    padding: 0 8px 6px 16px;
    font-size: 12px;
  }
  button,
  .all {
    color: inherit;
    border: 0;
    background: none;
    cursor: pointer;
    font: inherit;
    padding: 4px;
    border-radius: var(--list-corner-radius, 4px);
    &:hover {
      background: var(--sidebar-hover-bg);
    }
  }
}
.queue-header,
.queue-row,
.log,
.toggle,
.stop {
  display: flex;
  align-items: center;
  gap: 4px;
}
.toggle,
.log {
  flex: 1;
  min-width: 0;
  text-align: start;
}
.queue-header {
  min-height: 30px;
  .toggle {
    font-weight: 600;
  }
  .chevron {
    width: 7px;
    height: 7px;
    margin-inline: 4px;
    flex: none;
  }
  [aria-expanded='true'] .chevron {
    transform: rotate(90deg);
  }
}
.name,
.toggle span:first-of-type,
.all {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.name {
  flex: 1;
}
.count,
.elapsed {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.elapsed,
.all {
  opacity: 0.8;
}
.queue-row {
  min-height: 26px;
}
.stop {
  flex: none;
}
</style>
