<template>
  <div
    class="settings-catalog-card settings-data-form"
    :class="{
      'settings-data-form--pointer': pointerInteraction,
      'settings-catalog-card--clickable': clickable,
      'settings-catalog-card--lift': clickable && liftOnHover,
      'settings-catalog-card--selected': selected,
      'settings-catalog-card--disabled': disabled
    }"
    :role="cardButton ? 'button' : undefined"
    :tabindex="cardButton ? (disabled ? -1 : 0) : undefined"
    :aria-label="cardButton ? title : undefined"
    :aria-disabled="cardButton ? disabled : undefined"
    :aria-current="selected ? 'true' : undefined"
    @click="activateCard"
    @keydown="handleKeydown"
  >
    <SettingsCard class="settings-catalog-card__surface">
      <div
        class="settings-catalog-card__content"
        :class="{ 'settings-catalog-card__content--with-icon': $slots.icon }"
      >
        <span v-if="$slots.icon" class="settings-catalog-card__icon" aria-hidden="true">
          <slot name="icon" />
        </span>
        <div class="settings-catalog-card__heading">
          <component
            :is="`h${headingLevel}`"
            class="settings-catalog-card__heading-text"
            :class="{ 'settings-field-label': fieldLabelTitle }"
          >
            <span
              v-if="cardButton || (clickable && (disabled || actionLabel))"
              class="settings-catalog-card__title"
              >{{ title }}</span
            >
            <button
              v-else
              type="button"
              class="settings-catalog-card__title"
              :disabled="disabled"
              @click.stop="manage"
            >
              {{ title }}
            </button>
          </component>
          <span
            v-if="clickable && !disabled && !actionLabel"
            class="settings-catalog-card__edit"
            aria-hidden="true"
          >
            <slot name="action-icon"
              ><el-icon><EditPen /></el-icon
            ></slot>
          </span>
          <span
            v-if="!clickable && statusLabel"
            class="settings-catalog-card__status"
            :class="{ 'settings-catalog-card__status--primary': statusTone === 'primary' }"
          >
            {{ statusLabel }}
          </span>
        </div>
        <slot>
          <p v-if="description" class="settings-catalog-card__description">{{ description }}</p>
        </slot>
        <div
          v-if="
            $slots['footer-action'] || categoryLabel || actionLabel || (clickable && statusLabel)
          "
          class="settings-catalog-card__footer"
        >
          <span v-if="categoryLabel" class="settings-catalog-card__category">{{
            categoryLabel
          }}</span>
          <component
            :is="cardButton ? 'span' : 'button'"
            v-if="clickable && actionLabel && !disabled"
            :type="cardButton ? undefined : 'button'"
            class="settings-catalog-card__link"
            :aria-hidden="cardButton || undefined"
            :aria-label="cardButton ? undefined : `${actionLabel}: ${title}`"
            @click.stop="manage"
          >
            {{ actionLabel
            }}<el-icon v-if="showActionArrow" aria-hidden="true"><ArrowRight /></el-icon>
          </component>
          <span
            v-if="clickable && statusLabel"
            class="settings-catalog-card__status"
            :class="{ 'settings-catalog-card__status--primary': statusTone === 'primary' }"
          >
            {{ statusLabel }}
          </span>
          <el-button
            v-if="!clickable && actionLabel"
            class="settings-catalog-card__action"
            :disabled="disabled"
            :aria-label="`${actionLabel}: ${title}`"
            @click="manage"
          >
            {{ actionLabel }}
          </el-button>
          <div
            v-if="$slots['footer-action']"
            class="settings-catalog-card__footer-action"
            @click.stop
          >
            <slot name="footer-action" />
          </div>
        </div>
      </div>
    </SettingsCard>
  </div>
</template>

<script>
import SettingsCard from './SettingsCard.vue'
import inputModality from './inputModality'
import './controlStyles.scss'

export default {
  name: 'SettingsCatalogCard',
  components: { SettingsCard },
  mixins: [inputModality],
  props: {
    title: { type: String, required: true },
    fieldLabelTitle: Boolean,
    description: { type: String, default: '' },
    categoryLabel: { type: String, default: '' },
    statusLabel: { type: String, default: '' },
    statusTone: {
      type: String,
      default: 'neutral',
      validator: (value) => ['neutral', 'primary'].includes(value)
    },
    actionLabel: { type: String, default: '' },
    showActionArrow: { type: Boolean, default: true },
    liftOnHover: { type: Boolean, default: true },
    clickable: Boolean,
    selected: Boolean,
    headingLevel: {
      type: [Number, String],
      default: 4,
      validator: (value) => [4, 5, 6].includes(Number(value))
    },
    disabled: Boolean
  },
  emits: ['manage'],
  computed: {
    // Cards with a separate footer control need an independent keyboard entry
    // for the primary action. Otherwise the whole card is a single button.
    cardButton() {
      return this.clickable && !this.$slots['footer-action']
    }
  },
  methods: {
    activateCard(event) {
      if (this.clickable && !event?.defaultPrevented) this.manage()
    },
    handleKeydown(event) {
      if (
        !this.clickable ||
        event.target !== event.currentTarget ||
        !['Enter', ' '].includes(event.key)
      ) {
        return
      }
      event.preventDefault()
      if (!event.repeat) this.manage()
    },
    manage() {
      if (!this.disabled) this.$emit('manage')
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-catalog-card {
  --settings-control-background: var(--el-fill-color-light);
  --settings-control-hover-background: var(--el-fill-color);
  display: grid;
  box-sizing: border-box;
  width: 100%;
  max-width: var(--settings-catalog-card-max-width, 360px);
  min-height: 140px;
  height: var(--settings-catalog-card-height, auto);
  min-width: 0;
  border-radius: 8px;
}

.settings-catalog-card__surface {
  display: flex;
  flex-direction: column;
  min-width: 0;
  transition:
    border-color 160ms ease-out,
    box-shadow 160ms ease-out,
    transform 160ms ease-out;

  :deep(> .settings-card__body) {
    flex: 1;
    flex-direction: row;
    gap: 12px;
    padding: 17px 18px 14px;
  }
}

.settings-catalog-card--clickable {
  --settings-catalog-card-icon-box-size: 24px;
  cursor: pointer;

  .settings-catalog-card__heading {
    flex-wrap: nowrap;
    align-items: center;
  }

  .settings-catalog-card__title {
    display: block;
    background: transparent;
  }

  .settings-catalog-card__icon {
    align-self: center;
    width: var(--settings-catalog-card-icon-box-size);
    height: var(--settings-catalog-card-icon-box-size);
  }

  .settings-catalog-card__footer {
    flex-wrap: wrap;
  }

  @media (hover: hover) and (pointer: fine) {
    &:not(.settings-catalog-card--disabled):hover {
      .settings-catalog-card__surface {
        border-color: var(--el-color-primary);
      }

      &.settings-catalog-card--lift .settings-catalog-card__surface {
        box-shadow: 0 3px 10px rgb(0 0 0 / 8%);

        @media (prefers-reduced-motion: no-preference) {
          transform: translateY(-2px);
        }
      }

      .settings-catalog-card__edit {
        opacity: 1;
      }
    }
  }

  &.settings-catalog-card--lift:not(.settings-catalog-card--disabled):active
    .settings-catalog-card__surface {
    box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
    transition-duration: 0s;
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }

  &:not(.settings-data-form--pointer):focus-visible .settings-catalog-card__edit {
    opacity: 1;
  }

  &.settings-data-form--pointer:focus {
    outline: none;
  }

  &.settings-catalog-card--disabled {
    cursor: not-allowed;
  }
}

.settings-catalog-card--selected:not(.settings-catalog-card--disabled)
  .settings-catalog-card__surface {
  border-color: var(--el-color-primary);
}

.settings-catalog-card__content {
  display: grid;
  flex: 1;
  grid-template-columns: [content] minmax(0, 1fr);
  grid-template-rows: max-content;
  gap: 12px;
  min-width: 0;
}

.settings-catalog-card__content--with-icon {
  grid-template-columns: auto [content] minmax(0, 1fr);
}

.settings-catalog-card__heading,
.settings-catalog-card__description,
.settings-catalog-card__footer {
  grid-column: content;
}

.settings-catalog-card__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 9px;
  min-width: 0;

  .settings-catalog-card__heading-text {
    flex: 1 1 100px;
    min-width: 0;
    margin: 0;
    line-height: 1.55;

    &:not(.settings-field-label) {
      color: var(--color-text-primary);
      font-size: 14px;
      font-weight: 500;
    }
  }
}

.settings-catalog-card__icon {
  display: inline-flex;
  align-self: start;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 22px;
  color: var(--el-text-color-secondary);
  font-size: 16px;

  :deep(svg) {
    width: 16px;
    height: 16px;
  }
}

.settings-catalog-card__title {
  max-width: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: start;
  overflow-wrap: anywhere;
}

button.settings-catalog-card__title {
  cursor: pointer;

  &:not(:disabled):hover {
    background-color: var(--settings-control-background);
  }

  &:not(:disabled):active {
    background-color: var(--settings-control-hover-background);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 3px;
  }

  &:disabled {
    cursor: not-allowed;
  }
}

.settings-catalog-card__description {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.settings-catalog-card__edit {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  box-sizing: border-box;
  width: var(--settings-catalog-card-icon-box-size);
  height: var(--settings-catalog-card-icon-box-size);
  margin-inline-start: auto;
  border: 1px solid var(--el-border-color-light);
  border-color: color-mix(in srgb, var(--el-color-primary) 35%, var(--el-bg-color, white));
  border-radius: 6px;
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
  background-color: color-mix(in srgb, var(--el-color-primary) 8%, var(--el-bg-color, white));
  font-size: 14px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 160ms ease-out;
}

.settings-catalog-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  margin-top: auto;
}

.settings-catalog-card__footer-action {
  display: flex;
  margin-inline-start: auto;
}

.settings-catalog-card__link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-color-primary);
  font-size: 12px;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .settings-catalog-card:not(:hover, :focus-visible)
    .settings-catalog-card__link:not(:focus-visible) {
    opacity: 0;
  }
}

.settings-catalog-card__status,
.settings-catalog-card__category {
  min-width: 0;
  font-size: 11px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.settings-catalog-card__category {
  color: var(--el-text-color-secondary);
}

.settings-catalog-card__status {
  flex: 0 0 auto;
  max-width: 100%;
  margin-inline-start: auto;
  padding: 2px 6px;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-text-color-secondary);
  background-color: var(--settings-control-background);
}

.settings-catalog-card__status--primary {
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}

.el-button.settings-catalog-card__action {
  --el-button-bg-color: var(--settings-control-background);
  --el-button-text-color: var(--el-text-color-regular);
  flex: 0 0 auto;
  height: 28px;
  max-width: 100%;
  margin: 0 0 0 auto;
  padding: 6px 10px;
  border-radius: var(--list-corner-radius, 4px);
  font-size: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .settings-catalog-card__surface,
  .settings-catalog-card__edit {
    transition: none;
  }
}
</style>
