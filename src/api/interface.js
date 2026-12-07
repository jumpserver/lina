import request from '@/utils/request'

export function updateInterface(changes) {
  // PATCH preserves the active theme and vendor fields when only one image changes.
  if (Object.values(changes).some((value) => value instanceof File)) {
    const data = new FormData()
    for (const [name, value] of Object.entries(changes)) data.append(name, value)
    return request.patch('/api/v1/xpack/interface/setting/', data)
  }
  return request.patch('/api/v1/xpack/interface/setting/', changes)
}

export function getInterfaceInfo() {
  return request({
    url: '/api/v1/xpack/interface/setting/',
    method: 'get'
  })
}

export function restoreInterface() {
  return request({
    url: '/api/v1/xpack/interface/setting/restore/',
    method: 'put'
  })
}

export function importLicense(formData) {
  return request({
    url: '/api/v1/xpack/license/import',
    method: 'post',
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    data: formData
  })
}

export function previewThemes() {
  return request({
    url: `/api/v1/xpack/interface/setting/themes/`,
    method: 'get'
  })
}
