<template>
  <div>
    <el-link
      v-button-tooltip="$tc('Ticket')"
      target="_blank"
      underline="never"
      :aria-label="$tc('Ticket')"
      @click="goToTickets"
    >
      <el-badge
        :hidden="assignedTicketCount === 0"
        :value="assignedTicketCount"
        size="small"
        type="primary"
      >
        <svg-icon icon-class="nav-clipboard" />
      </el-badge>
    </el-link>
  </div>
</template>

<script>
import { getTicketOpenCount } from '@/api/ticket'
import { mapGetters } from 'vuex'

export default {
  name: 'WebTerminal',
  data() {
    return {
      assignedTicketCount: 0
    }
  },
  computed: {
    ...mapGetters(['currentUser'])
  },
  created() {
    this.ticketsOpenedCount()
  },
  methods: {
    ticketsOpenedCount() {
      getTicketOpenCount(this.currentUser.id).then((data) => {
        this.assignedTicketCount = data.count
      })
    },
    goToTickets() {
      // this.$router.push({ name: 'TicketList' })
      this.$router.push('/tickets/assigned-tickets')
    }
  }
}
</script>

<style scoped>
.el-link {
  color: #606266 !important;
  font-size: 13px;
  font-weight: 400;
}

.icon {
  color: #fff;
}
</style>
