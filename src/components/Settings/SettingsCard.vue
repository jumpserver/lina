<template>
  <section v-show="!hidden" class="settings-card" :class="{ 'settings-card--compact': compact }">
    <header v-if="title || description || hasHeaderContent()" class="settings-card__header">
      <slot name="header">
        <div class="settings-card__heading" :class="{ 'has-extra': headerExtra }">
          <h3 v-if="title">{{ title }}</h3>
          <component :is="headerExtra" v-if="headerExtra" class="settings-card__extra" />
          <SettingsFieldHelp
            v-if="description"
            class="settings-card__description"
            :text="description"
            :summary="descriptionSummary"
          />
        </div>
      </slot>
    </header>
    <div v-show="!collapsed" class="settings-card__body">
      <slot />
    </div>
    <footer v-if="$slots.footer" v-show="!collapsed" class="settings-card__footer">
      <slot name="footer" />
    </footer>
  </section>
</template>

<script>
import { Comment, Fragment, Text } from 'vue'
import { observeCardFieldLayout } from './cardFieldLayout'
import SettingsFieldHelp from './SettingsFieldHelp.vue'

const hasContent = (nodes) =>
  Array.isArray(nodes) &&
  nodes.some((node) => {
    if (!node) return false
    if (node.type === Comment) return false
    if (node.type === Fragment) return hasContent(node.children)
    if (node.type === Text) return !!String(node.children || '').trim()
    return true
  })

export default {
  name: 'SettingsCard',
  components: { SettingsFieldHelp },
  props: {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    descriptionSummary: { type: String, default: '' },
    headerExtra: { type: [Object, Function], default: null },
    compact: Boolean,
    hidden: Boolean,
    collapsed: Boolean
  },
  mounted() {
    this.observeFieldLayout()
  },
  activated() {
    this.observeFieldLayout()
  },
  deactivated() {
    this.stopFieldLayout?.()
  },
  beforeUnmount() {
    this.stopFieldLayout?.()
  },
  methods: {
    hasHeaderContent() {
      // DataForm forwards named slots even when the caller supplies no content.
      return hasContent(this.$slots.header?.())
    },
    observeFieldLayout() {
      this.stopFieldLayout?.()
      this.stopFieldLayout = observeCardFieldLayout(this.$el)
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-card {
  --settings-field-gap: 26px;
  container: settings-card / inline-size;
  box-sizing: border-box;
  min-width: 0;
  min-block-size: var(--settings-card-min-height, 0px);
  margin: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  background: var(--panel-background-color, var(--el-bg-color, #fff));
}

.settings-card__header {
  padding: 22px 26px 0;
  background: transparent;
}

.settings-card__heading {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-light);

  h3 {
    margin: 0;
    color: var(--settings-strong-text-color, #202124);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;

    @supports (color: color-mix(in srgb, black, white)) {
      color: var(
        --settings-strong-text-color,
        color-mix(in srgb, var(--color-text-primary) 65%, black)
      );
    }
  }
}

.settings-card__heading.has-extra {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  column-gap: 12px;

  .settings-card__extra {
    margin-inline-start: auto;
  }

  .settings-card__description {
    flex-basis: 100%;
  }
}

.settings-card__heading > .settings-card__description {
  margin: 5px 0 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-card__body {
  display: flex;
  flex-direction: column;
  gap: var(--settings-field-gap);
  padding: 22px 26px 25px;
  border: 0;
}

.settings-card__footer {
  padding: 16px 26px;
  border-top: 1px solid var(--el-border-color-light);
}

.settings-card--compact {
  --settings-field-gap: 20px;
}

@container settings-card (max-width: 560px) {
  .settings-card__header {
    padding: 20px 20px 0;
  }

  .settings-card__body {
    padding: 20px;
  }

  .settings-card__footer {
    padding-inline: 20px;
  }
}

@container settings-card (max-width: 350px) {
  .settings-card__header {
    padding: 16px 16px 0;
  }

  .settings-card__body {
    padding: 20px 16px;
  }

  .settings-card__footer {
    padding-inline: 16px;
  }
}
</style>
