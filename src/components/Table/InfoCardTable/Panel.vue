<template>
  <div class="info-panel" @click="gotoDetail">
    <div class="panel-header">
      <div class="panel-title">
        <el-avatar :src="imageUrl" shape="square" />
        <div class="title-display">
          <span class="name" v-button-tooltip.verbatim="object.name">{{ object.name }}</span>
          <span class="comment">{{ object.provider.label }}</span>
        </div>
      </div>
      <div v-if="iActions.length !== 0" class="panel-actions" @click="handleClick($event)">
        <el-dropdown
          popper-class="info-card-action-dropdown action-dropdown"
          trigger="click"
          @command="handleAction"
        >
          <el-button size="small">
            <el-icon class="el-icon--right"><More /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="action in iActions"
                :key="action.name"
                :class="action.class"
                :divided="action.divided"
                :command="action"
                :disabled="action.disabled"
              >
                {{ action.name }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>
    <div class="panel-content">
      <InfoPanel :infos="getInfos(object)" />
    </div>
    <el-row class="panel-footer" />
  </div>
</template>

<script>
import { prepareActionMenu } from '../actionMenu'
import InfoPanel from './Info.vue'

export default {
  name: 'CardPanel',
  components: {
    InfoPanel
  },
  props: {
    tableConfig: {
      type: Object,
      default: () => ({})
    },
    object: {
      type: Object,
      required: true
    },
    actions: {
      type: Array,
      default: () => []
    },
    infos: {
      type: Array,
      default: () => []
    },
    getImage: {
      type: Function,
      default: (obj) => ''
    },
    getInfos: {
      type: Function,
      default: (obj) => []
    },
    handleUpdate: {
      type: Function,
      default: () => {}
    },
    onView: {
      type: Function,
      default: () => {}
    }
  },
  data() {
    return {
      defaultActions: [
        {
          id: 'update',
          name: this.$tc('Update'),
          icon: 'el-icon-edit',
          callback: this.handleUpdate,
          disabled: this.isDisabled('change')
        },
        {
          id: 'delete',
          name: this.$tc('Delete'),
          icon: 'el-icon-delete',
          callback: this.handleDelete,
          disabled: this.isDisabled('delete')
        }
      ]
    }
  },
  computed: {
    imageUrl() {
      return this.getImage(this.object)
    },
    iActions() {
      const mergedActions = new Map()
      this.defaultActions.forEach((a) => {
        mergedActions.set(a.id, { ...a })
      })
      this.actions.forEach((a) => {
        mergedActions.set(a.id, { ...a })
      })
      return prepareActionMenu(Array.from(mergedActions.values()))
    }
  },
  mounted() {
    // this.$log.debug('>>> Object: ', this.object)
  },
  methods: {
    isDisabled(action) {
      const app = this.tableConfig.permissions?.app
      const resource = this.tableConfig.permissions?.resource
      return !this.$hasPerm(`${app}.${action}_${resource}`)
    },
    gotoDetail() {
      this.onView(this.object)
    },
    handleClick(event) {
      event.stopPropagation()
    },
    handleAction(action) {
      if (!action.disabled) {
        action.callback(this.object)
      }
    },
    handleDelete() {
      const url = this.tableConfig.url
      this.$confirm(this.$tc('DeleteConfirmMessage'), this.$tc('Delete'), {
        confirmButtonText: this.$tc('Confirm'),
        cancelButtonText: this.$tc('Cancel'),
        type: 'warning'
      }).then(() => {
        this.$axios.delete(`${url}${this.object.id}/`).then(() => {
          this.$message({
            type: 'success',
            message: this.$tc('DeleteSuccess')
          })
          this.$emit('refresh')
        })
      })
    }
  }
}
</script>

<style lang="scss" scoped>
div.info-panel {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: auto !important;
  padding: 10px;
  gap: 10px;
  overflow: visible;
  cursor: pointer;

  .panel-header {
    padding: 10px 20px;
    //border-bottom: solid 1px #e7eaec;
    display: flex;
    justify-content: space-between;
    gap: 10px;

    .panel-title {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      min-width: 0;
      font-weight: 600;
      gap: 10px;

      .title-display {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        min-width: 0;
        overflow: hidden;
        text-align: left;

        .name {
          width: 100%;
          overflow: hidden;
          font-size: 1.1em;
          color: #555555;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .comment {
          color: #62686c;
          font-weight: 300;
          font-size: 0.8em;
        }
      }

      :deep(.el-avatar) {
        flex-shrink: 0;
        background: #fff;
      }
    }

    .panel-actions {
      display: flex;
      flex: 0 0 auto;
      align-items: center;

      :deep(.el-button.el-button--small) {
        padding: 5px 7px;

        .el-icon--right {
          margin-left: 0;
        }
      }
    }
  }

  .panel-content {
    display: block;
    flex: 1 1 auto;
    min-height: 0;
    height: auto !important;
    overflow: visible;
    padding: 1px 25px 10px;

    .panel-image {
      margin: auto 5px;
      width: 100px;
    }

    .panel-info {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
  }

  .el-divider--horizontal {
    margin: 5px 0;
  }
}
</style>

<style lang="scss">
.info-card-action-dropdown.el-dropdown__popper {
  .el-dropdown-menu--small {
    padding: 6px var(--dropdown-inset);
  }

  .el-dropdown-menu__item {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 20px;
    font-size: 13px;
    line-height: 34px;
  }
}
</style>
