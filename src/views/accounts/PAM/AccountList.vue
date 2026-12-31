<template>
  <AccountList :key="payload" :show-tree="false" :extra-query="dashboardFilters.get(payload)" />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AccountList from '@/views/accounts/Account/AccountList.vue'

const route = useRoute()
const payload = computed(() => route.query.payload)
const dashboardFilters = new Map([
  ['privileged', { privileged: '1' }],
  ['resetSecret', { secret_reset: '1' }],
  ['connectable', { connectivity: 'ok' }],
  ['is_active', { is_active: '1' }]
])
</script>
