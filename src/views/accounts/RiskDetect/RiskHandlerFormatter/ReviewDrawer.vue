<template>
  <el-drawer
    :model-value="visible"
    :title="$t('RiskReview')"
    append-to-body
    class="drawer risk-review-drawer"
    size="min(520px, 100%)"
    destroy-on-close
    @update:model-value="$emit('update:visible', $event)"
  >
    <div class="drawer__content risk-items" :class="{ 'is-batch': rows }">
      <section v-for="r in iRows" :key="r.id" class="risk-item">
        <header class="account-header">
          <h3>{{ r.account?.username || r.username }}</h3>
          <el-tag size="small" type="danger" effect="plain">
            {{ r.risk.label || r.risk.value }}
          </el-tag>
          <div class="asset">
            <svg-icon icon-class="nav-server" /> {{ r.account?.asset?.name || r.asset.name }}
          </div>
        </header>
        <el-timeline :reverse="true">
          <el-timeline-item
            v-for="detail in r.details"
            :key="detail.datetime || detail.date"
            :icon="getDetailIcon(detail)"
            :timestamp="formatTimestamp(detail.datetime || detail.date)"
            :type="getDetailType(detail)"
          >
            <template v-if="detail.type === 'process'">
              {{ actionMap[detail.action]?.label || detail.action }}
              <span v-if="detail.processor" class="processor">
                <svg-icon icon-class="user-o" /> {{ detail.processor }}
              </span>
              <div v-if="detail.comment" class="comment">{{ detail.comment }}</div>
            </template>
            <template v-else-if="detail.diff">
              {{ $t('Diff') }}
              <pre>{{ detail.diff }}</pre>
            </template>
            <span v-else>{{ detail.message || getDetectionText(r.risk, detail) }}</span>
          </el-timeline-item>
        </el-timeline>
      </section>
    </div>
    <template v-if="!isRootOrg" #footer>
      <template v-if="isPending">
        <el-input v-model="comment" :placeholder="$tc('PleaseEnterReason')" type="textarea" />
        <el-button size="small" type="primary" @click="handleClose">
          {{ $t('Close') }}
        </el-button>
        <el-button size="small" @click="handleIgnore">
          {{ $t('IgnoreAlert') }}
        </el-button>
      </template>
      <el-button v-else size="small" @click="handleReopen">{{ $t('Reopen') }}</el-button>
    </template>
  </el-drawer>
</template>

<script>
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { riskActions } from './const'

export default {
  name: 'ReviewDraw',
  props: {
    row: {
      type: Object,
      default: () => ({})
    },
    visible: {
      type: Boolean,
      default: false
    },
    showButtons: {
      type: Boolean,
      default: true
    },
    rows: {
      type: Array,
      default: null
    }
  },
  data() {
    return {
      comment: ''
    }
  },
  computed: {
    actionMap() {
      return riskActions.reduce((acc, cur) => {
        acc[cur.name] = cur
        return acc
      }, {})
    },
    iRows() {
      return this.rows ?? [this.row]
    },
    isPending() {
      return this.iRows[0]?.status?.value === '0'
    },
    isRootOrg() {
      return this.$store.getters.currentOrgIsRoot
    }
  },
  methods: {
    handleClose() {
      this.$emit('handle', { action: 'close', comment: this.comment })
    },
    formatTimestamp(datetime) {
      return toSafeLocalDateStr(datetime)
    },
    handleReopen() {
      this.$emit('handle', { action: 'reopen' })
    },
    handleIgnore() {
      this.$emit('handle', { action: 'ignore', comment: this.comment })
    },
    getDetailIcon(detail) {
      if (detail.action === 'reopen') {
        return 'el-icon-refresh'
      }
      switch (detail.status) {
        case '1':
          return 'el-icon-check'
        case '2':
          return 'el-icon-close-notification'
        default:
          return ''
      }
    },
    getDetailType(detail) {
      if (detail.type !== 'process') {
        return 'warning'
      }
      switch (detail.action) {
        case 'ignore':
          return 'danger'
        case 'reopen':
          return 'primary'
        default:
          return 'success'
      }
    },
    getDetectionText(risk, detail) {
      const label = risk.label || risk.value
      if (detail.type === 'init') {
        return this.$t('RiskFirstDetected', { risk: label })
      }
      if (detail.type === 'refind') {
        return this.$t('RiskDetectedAgain', { risk: label })
      }
      if (risk.value === 'long_time_no_login' && detail.date) {
        return this.$t('LastLoginTime') + ': ' + this.formatTimestamp(detail.date)
      }
      if (risk.value === 'long_time_password' && detail.date) {
        return this.$t('LastChangeTime') + ': ' + this.formatTimestamp(detail.date)
      }
      return label
    }
  }
}
</script>

<style lang="scss" scoped>
.risk-items {
  padding: 20px;
  overflow-wrap: anywhere;

  &.is-batch {
    padding: 16px;
    background: var(--page-content-background-color);

    .risk-item {
      padding: 16px;
      background: var(--panel-background-color);
      border: 1px solid var(--el-border-color-lighter);
      border-radius: var(--list-corner-radius, 4px);

      + .risk-item {
        margin-top: 12px;
      }
    }
  }
}

.account-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding-bottom: 16px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  h3 {
    margin: 0;
    color: var(--el-text-color-primary);
    font-size: 16px;
    font-weight: 600;
  }
}

.asset {
  flex-basis: 100%;
}

.asset,
.processor {
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.processor {
  margin-inline-start: 8px;
}

.el-timeline {
  padding-left: 2px;
  margin: 0;
  line-height: 1.5;

  .el-timeline-item:last-child {
    padding-bottom: 0;
  }
}

.comment,
pre {
  margin: 6px 0 0;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
}

pre {
  padding: 8px 12px;
  background: var(--el-fill-color-light);
  border-radius: var(--list-corner-radius, 4px);
}

:global(.risk-review-drawer > .el-drawer__footer) {
  border-top: 1px solid var(--el-border-color-lighter);
  padding: 16px 20px;
}

.el-textarea {
  margin-bottom: 12px;
}
</style>
