import request from '@/utils/request'
import { openTaskPage } from '@/utils/jms'

export async function runAssetTask(url, payload) {
  const { task } = await request.post(url, payload)
  openTaskPage(task)
}
