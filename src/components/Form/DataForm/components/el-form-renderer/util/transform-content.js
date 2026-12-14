/* eslint-disable no-sequences */
import * as _ from 'lodash-es'
import { markRaw, toRaw } from 'vue'
/**
 * content 的每一项会浅拷贝一层
 * 只可以在 item 层新增修改属性，如 item.a = b
 * 不可以直接修改值，避免影响原 content，如 item.a.b = c
 */
export default function transformContent(content) {
  return content.map(({ ...item }) => {
    if (item.type === 'group') {
      item.items = transformContent(item.items)
    } else {
      removeDollarInKey(item)
      extractRulesFromComponent(item)
      // 有些旧写法是 checkboxGroup & radioGroup
      item.type = _.kebabCase(item.type)
    }

    // 使用 markRaw 标记组件定义，避免被 Vue 变成响应式对象
    if (item.component && typeof item.component !== 'string') {
      item.component = markRaw(toRaw(item.component))
    }

    return item
  })
}

function removeDollarInKey(item) {
  Object.keys(item)
    .filter((k) => k.startsWith('$'))
    .filter((k) => !(k.slice(1) in item))
    .forEach((k) => ((item[k.slice(1)] = item[k]), delete item[k]))
}

export function extractRulesFromComponent(item) {
  if (item.overrideRules) return
  const { component } = item
  // 使用全局注册的组件暂时无法处理
  if (!component || typeof component === 'string') return

  const { rules = [] } = component
  item.rules = [...(item.rules || []), ...(typeof rules === 'function' ? rules(item) : rules)]
}
