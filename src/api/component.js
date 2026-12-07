import request from '@/utils/request'

export function getLokiLog(data, signal) {
  return request({
    url: `/api/v1/terminal/loki/logs/`,
    method: 'get',
    params: data,
    signal,
    disableFlashErrorMsg: true
  })
}
