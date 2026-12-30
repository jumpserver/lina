<template>
  <PasswordInput :attrs="inputAttrs" :value="value" @input="handleInput" />
</template>

<script>
import PasswordInput from './PasswordInput.vue'
import { mapGetters } from 'vuex'
import { userPasswordRules } from './userPasswordRules'

export default {
  name: 'UserPassword',
  components: { PasswordInput },
  inheritAttrs: false,
  emits: ['input'],
  props: {
    value: {
      type: String,
      default: ''
    }
  },
  rules: userPasswordRules,
  computed: {
    ...mapGetters(['publicSettings']),
    inputAttrs() {
      const { modelValue, userIsOrgAdmin, ...attrs } = this.$attrs
      return {
        ...Object.fromEntries(Object.entries(attrs).filter(([name]) => !/^on[A-Z]/.test(name))),
        showStrengthMeter: true
      }
    }
  },
  methods: {
    handleInput(value) {
      this.$emit('input', value)
    }
  }
}
</script>

<style lang="scss" scoped></style>
