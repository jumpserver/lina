import request from '@/utils/request'

export function getTaskDetail(id, config) {
  return request({
    ...config,
    url: `/api/v1/ops/job-execution/task-detail/${id}/`,
    method: 'get'
  })
}

export function getJobTemplate(id, config) {
  return request({
    ...config,
    url: `/api/v1/ops/job-templates/${id}/`,
    method: 'get'
  })
}

export function uploadProject(form) {
  return request({
    url: '/api/v1/ops/projects/',
    method: 'post',
    headers: { 'Content-Type': 'multipart/form-data' },
    data: form
  })
}

export function renameFile(playbookId, node) {
  return request({
    url: `/api/v1/ops/project/${playbookId}/file/`,
    method: 'patch',
    data: node
  })
}

export function createJobTemplate(form, config) {
  return request({
    ...config,
    url: '/api/v1/ops/job-templates/',
    method: 'post',
    data: form
  })
}

export function stopJob(form, config) {
  return request({
    ...config,
    url: '/api/v1/ops/job-executions/stop/',
    method: 'post',
    data: form
  })
}

export function cancelFileUpload(jobId, config) {
  return request({
    ...config,
    url: '/api/v1/ops/job-templates/cancel-upload/',
    method: 'post',
    data: { job_id: jobId }
  })
}

export function JobUploadFile(form, config = {}) {
  return request({
    url: '/api/v1/ops/job-templates/upload/',
    method: 'post',
    timeout: 60 * 60 * 1000,
    data: form,
    ...config,
    headers: { 'Content-Type': 'multipart/form-data', ...config.headers }
  })
}
