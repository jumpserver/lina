// Shared persistence policy: ordinary cards save complete edits automatically;
// FormCards and explicit confirmation dialogs keep their own submit boundary.
import getEnableWhenStatus from '@/components/Form/DataForm/components/el-form-renderer/util/enable-when'
import * as _ from 'lodash-es'

export default {
  props: {
    // Ordered batches for pages backed by independent endpoints. Each one
    // advances its own saved values and keeps its own validation/retry state.
    autoSaveGroups: { type: Array, default: () => [] },
    saveMode: {
      type: String,
      default: 'auto',
      validator: (value) => ['auto', 'manual'].includes(value)
    }
  },
  data() {
    return {
      autoSaveRunning: false,
      autoSavePromise: null,
      autoSaveTimer: null,
      saveStrategyActive: false,
      readyAutoInputs: new Map(),
      autoSaveAttempts: {},
      autoSaveErrors: {},
      pendingCardId: null,
      failedValidationCards: new Set(),
      warningCardIds: [],
      cardWarningTimer: null,
      cardWarningAnimations: []
    }
  },
  computed: {
    formCardFieldNames() {
      return new Set(
        this.fieldGroups.filter((group) => group.formCard).flatMap((group) => group.fields)
      )
    },
    manualChangedFieldNames() {
      return this.changedFieldNames.filter((name) => this.isManualField(name))
    },
    dirtyCardIds() {
      const changed = new Set(this.changedFieldNames)
      return this.fieldGroups
        .filter((group) => group.formCard && group.fields.some((name) => changed.has(name)))
        .map((group) => group.id)
    },
    incompleteFieldNames() {
      if (!this.canSubmit || this.loading || this.savedValues === null || this.groupForm === null) {
        return []
      }
      const readonly = this.forwardedAttrs?.readonly ?? this.$attrs?.readonly
      if (this.readonly || readonly === '' || readonly) return []
      const visibleCardFields = new Set(
        this.fieldGroups
          .filter((group) => group.formCard && !group.hidden && !group.collapsed)
          .flatMap((group) => group.fields)
      )
      return this.totalFields
        .filter((field) => {
          if (!visibleCardFields.has(field.id)) return false
          const hidden =
            typeof field.hidden === 'function' ? field.hidden(this.groupForm, field) : field.hidden
          if (
            hidden ||
            !getEnableWhenStatus(field.enableWhen, this.groupForm) ||
            this.collapsedFields?.includes(field.id) ||
            field.disabled ||
            field.readonly ||
            field.el?.disabled ||
            field.el?.readonly
          ) {
            return false
          }
          const required =
            (typeof field.required === 'function'
              ? field.required(this.groupForm)
              : field.required) ||
            (Array.isArray(field.rules) && field.rules.some((rule) => rule.required))
          if (!required) return false
          const value = this.groupForm[field.id]
          const isEmpty = this.fieldsMeta[field.id]?.isEmpty || field.isEmpty
          if (typeof isEmpty === 'function') return isEmpty(value, this.groupForm)
          return (
            value === null ||
            value === undefined ||
            (typeof value === 'string' && !value.trim()) ||
            (Array.isArray(value) && !value.length)
          )
        })
        .map((field) => field.id)
    },
    incompleteCardIds() {
      if (!this.failedValidationCards.size) return []
      const incomplete = new Set(this.incompleteFieldNames)
      return this.fieldGroups
        .filter(
          (group) =>
            this.failedValidationCards.has(group.id) &&
            group.fields.some((name) => incomplete.has(name))
        )
        .map((group) => group.id)
    }
  },
  watch: {
    dirtyCardIds(ids) {
      for (const id of this.failedValidationCards) {
        if (!ids.includes(id)) this.failedValidationCards.delete(id)
      }
    },
    groupForm: {
      deep: true,
      handler(values, previous) {
        const current = this.normalizeComparisonValues(values || {})
        const before = this.normalizeComparisonValues(previous || {})
        for (const name of Object.keys(current)) {
          if (!_.isEqual(current[name], before[name])) {
            // A new edit is a new attempt, even after returning to a value
            // whose previous request failed. Other fields keep their status.
            delete this.autoSaveAttempts[name]
            delete this.autoSaveErrors[name]
          }
        }
        this.scheduleAutoSave()
      }
    },
    isSubmitting(pending) {
      if (!pending) this.scheduleAutoSave()
    }
  },
  mounted() {
    this.saveStrategyActive = true
  },
  activated() {
    this.saveStrategyActive = true
    this.scheduleAutoSave()
  },
  deactivated() {
    this.stopSaveStrategy()
  },
  beforeUnmount() {
    this.stopSaveStrategy()
  },
  methods: {
    isManualField(name) {
      return this.saveMode === 'manual' || this.formCardFieldNames.has(name)
    },
    autoSaveTrigger(name) {
      const field = this.totalFields.find((item) => item.id === name)
      if (!field || this.fieldsMeta[name]?.persist === false) return null
      const explicit = this.fieldsMeta[name]?.autoSaveTrigger
      if (explicit) return explicit
      if (
        this.numericFields.includes(name) ||
        ['SettingsInput', 'SettingsNumberInput'].includes(field.component?.name) ||
        field.type === 'input'
      ) {
        return 'blur'
      }
      return 'change'
    },
    finishInputEdit(target) {
      // Removing a focused control during navigation can dispatch a final focusout.
      if (!this.saveStrategyActive) return
      // Reading field guidance must not retry an earlier failed input save.
      if (target.closest?.('.settings-field-help')) return
      const field = target.closest?.('[data-setting-field]')?.dataset.settingField
      if (!field || this.isManualField(field) || this.autoSaveTrigger(field) !== 'blur') return
      const values = this.normalizeComparisonValues(this.dataForm.getFormValue())
      this.readyAutoInputs.set(field, _.cloneDeep(values[field]))
      delete this.autoSaveAttempts[field]
      this.scheduleAutoSave()
    },
    handleAutoSaveKey(event) {
      if (event.key !== 'Enter' || event.isComposing || event.target.tagName !== 'INPUT') return
      const field = event.target.closest?.('[data-setting-field]')?.dataset.settingField
      if (!field || this.isManualField(field) || this.autoSaveTrigger(field) !== 'blur') return
      event.preventDefault()
      this.finishInputEdit(event.target)
    },
    stopSaveStrategy() {
      this.saveStrategyActive = false
      clearTimeout(this.autoSaveTimer)
      this.autoSaveTimer = null
      this.clearFormCardFeedback()
    },
    scheduleAutoSave() {
      if (!this.saveStrategyActive || this.saveMode !== 'auto' || this.autoSaveTimer !== null) {
        return
      }
      this.autoSaveTimer = setTimeout(async () => {
        this.autoSaveTimer = null
        if (
          !this.saveStrategyActive ||
          this.autoSaveRunning ||
          this.isSubmitting ||
          this.pendingCardId ||
          !this.canSubmit ||
          this.savedValues === null
        ) {
          return
        }
        const changes = this.getChangedValues(this.groupForm)
        const comparable = this.normalizeComparisonValues(changes)
        for (const name of new Set([
          ...Object.keys(this.autoSaveAttempts),
          ...Object.keys(this.autoSaveErrors),
          ...this.readyAutoInputs.keys()
        ])) {
          if (!Object.hasOwn(changes, name)) {
            delete this.autoSaveAttempts[name]
            delete this.autoSaveErrors[name]
            this.readyAutoInputs.delete(name)
          }
        }
        const fields = Object.keys(changes).filter((name) => {
          const trigger = this.autoSaveTrigger(name)
          return (
            !this.isManualField(name) &&
            trigger &&
            (trigger === 'change' ||
              (this.readyAutoInputs.has(name) &&
                _.isEqual(this.readyAutoInputs.get(name), comparable[name]))) &&
            (!Object.hasOwn(this.autoSaveAttempts, name) ||
              !_.isEqual(this.autoSaveAttempts[name], comparable[name]))
          )
        })
        if (!fields.length) return
        const group = this.autoSaveGroups.find((names) =>
          names.some((name) => fields.includes(name))
        )
        const batch = group ? fields.filter((name) => group.includes(name)) : fields
        this.autoSavePromise = this.commitAutomaticFields(batch)
        try {
          await this.autoSavePromise
        } finally {
          this.autoSavePromise = null
          this.scheduleAutoSave()
        }
      }, 0)
    },
    async validateSettingsFields(fields) {
      const form = this._getElFormInstance()
      const mounted = new Set((form?.fields || []).map((field) => field.propString))
      const names = fields.filter((name) => mounted.has(name))
      if (!names.length) return
      try {
        await form.validateField(names)
      } catch (error) {
        this.revealErrors(
          form.fields
            .filter((field) => names.includes(field.propString) && field.validateState === 'error')
            .map((field) => field.propString)
        )
        throw error
      }
    },
    async commitAutomaticFields(fields) {
      this.autoSaveRunning = true
      const snapshot = _.cloneDeep(
        Object.fromEntries(fields.map((name) => [name, this.groupForm[name]]))
      )
      const comparable = this.normalizeComparisonValues(snapshot)
      let submittedFields = []
      for (const name of fields) {
        this.autoSaveAttempts[name] = _.cloneDeep(comparable[name])
        this.readyAutoInputs.delete(name)
        delete this.autoSaveErrors[name]
      }
      try {
        const validFields = []
        for (const name of fields) {
          try {
            await this.validateSettingsFields([name])
            validFields.push(name)
          } catch {
            // An unfinished/invalid input must not block an unrelated switch.
          }
        }
        // A newer edit made during async validation gets its own turn.
        const current = this.normalizeComparisonValues(this.groupForm)
        const values = Object.fromEntries(
          validFields
            .filter((name) => _.isEqual(current[name], comparable[name]))
            .map((name) => [name, snapshot[name]])
        )
        submittedFields = Object.keys(values)
        if (submittedFields.length) await this.saveFields(values)
      } catch (error) {
        const detail = error?.response?.data
        const current = this.normalizeComparisonValues(this.groupForm)
        for (const name of submittedFields) {
          if (!_.isEqual(current[name], comparable[name])) continue
          const message = detail?.[name] || detail?.detail
          this.autoSaveErrors[name] = Array.isArray(message)
            ? message.join(' ')
            : typeof message === 'string'
              ? message
              : this.$t('SettingsForm.AutoSaveFailed')
        }
      } finally {
        this.autoSaveRunning = false
      }
    },
    async waitForAutoSave() {
      if (this.autoSavePromise) await this.autoSavePromise
    },
    retryAutoSave(name) {
      delete this.autoSaveAttempts[name]
      const values = this.normalizeComparisonValues(this.dataForm.getFormValue())
      this.readyAutoInputs.set(name, _.cloneDeep(values[name]))
      this.scheduleAutoSave()
    },
    async saveCard(id) {
      if (this.pendingCardId || !this.canSubmit) return
      const group = this.fieldGroups.find((item) => item.id === id && item.formCard)
      if (!group) return
      this.pendingCardId = id
      try {
        await this.waitForAutoSave()
        if (this.isSubmitting) return
        const current = this.dataForm.getFormValue()
        const snapshot = _.cloneDeep(
          Object.fromEntries(group.fields.map((name) => [name, current[name]]))
        )
        const comparable = this.normalizeComparisonValues(snapshot)
        try {
          await this.validateSettingsFields(group.fields)
          this.failedValidationCards.delete(id)
        } catch {
          this.failedValidationCards.add(id)
          return
        }
        const latest = this.normalizeComparisonValues(this.dataForm.getFormValue())
        // Validation may be asynchronous. Keep newer edits as a draft instead
        // of submitting values that did not pass this validation round.
        if (group.fields.some((name) => !_.isEqual(latest[name], comparable[name]))) return
        const values = this.getChangedValues(snapshot)
        if (!Object.keys(values).length) return
        await this.saveFields(values)
      } catch (error) {
        const data = error?.response?.data
        const knownFields = new Set(this.totalFields.map((field) => field.id))
        const fieldErrors = Object.fromEntries(
          Object.entries(
            data && typeof data === 'object' && !Array.isArray(data) ? data : {}
          ).filter(([name]) => knownFields.has(name))
        )
        if (Object.keys(fieldErrors).length) this.setErrors(fieldErrors)
        const detail = data?.detail || data?.non_field_errors || data?.error || data
        const message = Array.isArray(detail)
          ? detail.filter((item) => typeof item === 'string').join(' ')
          : typeof detail === 'string'
            ? detail
            : ''
        if (message || !Object.keys(fieldErrors).length) {
          this.$message.error(message || this.$t('SetFailed'))
        }
      } finally {
        this.pendingCardId = null
        this.scheduleAutoSave()
      }
    },
    resetCard(id, { defaults = false } = {}) {
      if (this.isSubmitting || this.pendingCardId || !this.canSubmit) return
      const group = this.fieldGroups.find((item) => item.id === id && item.formCard)
      if (!group || (defaults && !group.restoreDefaults)) return
      const source = defaults ? group.restoreDefaults : this.savedValues
      const fields = defaults ? Object.keys(source) : group.fields
      const current = this.dataForm.getFormValue()
      const values = Object.fromEntries(
        fields
          // An initially unset field can first appear in the draft after the user edits it.
          .filter((name) => Object.hasOwn(source, name) || Object.hasOwn(current, name))
          .map((name) => [name, _.cloneDeep(source[name])])
      )
      this.failedValidationCards.delete(id)
      this.dataForm.elForm.updateForm(values)
      this._getElFormInstance()?.clearValidate(fields)
      const errors = { ...this.serverErrors }
      fields.forEach((name) => delete errors[name])
      this.serverErrors = errors
    },
    async highlightFormCards({ shake = true } = {}) {
      this.clearFormCardFeedback()
      this.warningCardIds = [...this.dirtyCardIds]
      if (!this.warningCardIds.length) return
      const warningCards = this.warningCardIds
      await this.$nextTick()
      if (this.warningCardIds !== warningCards) return
      const cards = [...this.$el.querySelectorAll('.settings-form-card')].filter((element) =>
        this.warningCardIds.includes(element.dataset.cardId)
      )
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (shake && !reducedMotion) {
        // Animate only the action bar; keep the form and its inputs still.
        this.cardWarningAnimations = cards
          .map((card) =>
            card.querySelector(':scope > .settings-card__footer')?.animate?.(
              [0, -4, 4, -3, 3, 0].map((offset) => ({ transform: `translateX(${offset}px)` })),
              { duration: 360, easing: 'ease-in-out' }
            )
          )
          .filter(Boolean)
      }
      this.cardWarningTimer = setTimeout(this.clearFormCardFeedback, 1000)
      cards[0]
        ?.querySelector(':scope > .settings-card__footer')
        ?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })
    },
    clearFormCardFeedback() {
      clearTimeout(this.cardWarningTimer)
      this.cardWarningTimer = null
      this.cardWarningAnimations.forEach((animation) => animation.cancel())
      this.cardWarningAnimations = []
      this.warningCardIds = []
    }
  }
}
