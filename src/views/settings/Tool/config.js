import { TagInput } from '@/components/Form/FormFields'
import { createSettingsNumberField, SettingsInput } from '@/components/Settings'

export const tools = [
  { name: 'Ping', params: ['dest_ips'] },
  { name: 'Telnet', params: ['dest_ips', 'dest_port'] },
  { name: 'Nmap', params: ['dest_ips', 'dest_ports'] },
  {
    name: 'Tcpdump',
    params: ['interfaces', 'src_ips', 'src_ports', 'dest_ips', 'dest_ports'],
    dividers: ['src_ips', 'dest_ips']
  },
  { name: 'Traceroute', params: ['dest_ips'] }
].map(({ name, params, dividers = [] }) => {
  const type = name.toLowerCase()
  const fieldId = (param) => type + '_' + param
  return { name, type, params, fields: params.map(fieldId), dividers: dividers.map(fieldId) }
})

function listValues(values) {
  if (!Array.isArray(values)) return []
  return [...new Set(values.map((item) => String(item).trim()).filter(Boolean))]
}

export function createToolFields(t, tool) {
  const range = { min: 1, max: 65535 }
  const portError = t('SettingsForm.IntegerRange', range)
  const validPort = (port) => /^\d+$/.test(port) && +port >= range.min && +port <= range.max
  const portList = {
    component: TagInput,
    el: { placeholder: t('ToolSettings.Port') },
    rules: [
      {
        trigger: 'change',
        validator: (_, ports, done) => {
          const valid = listValues(ports).every(validPort)
          done(valid ? undefined : new Error(portError))
        }
      }
    ]
  }
  const address = {
    component: SettingsInput,
    el: { placeholder: t('ToolSettings.Address') }
  }
  const targetHelp = {
    nmap: 'ToolSettings.ScanTargetHelp',
    tcpdump: 'ToolSettings.DestinationAddressHelp',
    traceroute: 'ToolSettings.TraceTargetHelp'
  }
  const parameters = {
    dest_ips: {
      ...address,
      label: t('DestinationIP'),
      helpText: t(targetHelp[tool.type] || 'ToolSettings.TargetHelp')
    },
    src_ips: {
      ...address,
      label: t('SourceIP'),
      helpText: t('ToolSettings.SourceAddressHelp')
    },
    dest_port: {
      ...createSettingsNumberField(
        { ...range, showControls: false, placeholder: t('ToolSettings.Port') },
        portError
      ),
      label: t('DestinationPort'),
      helpText: t('ToolSettings.TelnetPortHelp')
    },
    dest_ports: {
      ...portList,
      label: t('DestinationPort'),
      helpText: t(
        tool.type === 'nmap' ? 'ToolSettings.ScanPortsHelp' : 'ToolSettings.DestinationPortsHelp'
      )
    },
    src_ports: {
      ...portList,
      label: t('SourcePort'),
      helpText: t('ToolSettings.SourcePortsHelp')
    },
    interfaces: {
      label: t('ToolSettings.Interfaces'),
      helpText: t('ToolSettings.InterfacesHelp'),
      component: TagInput,
      el: { placeholder: t('ToolSettings.InterfaceName') }
    }
  }

  const fieldsMeta = {}
  tool.params.forEach((param, index) => {
    const id = tool.fields[index]
    fieldsMeta[id] = { ...parameters[param], persist: false }
    if (param === 'dest_ips' && tool.type !== 'tcpdump') {
      fieldsMeta[id].rules = [
        { required: true, whitespace: true, trigger: 'blur', message: t('FieldRequiredError') }
      ]
    }
  })
  return fieldsMeta
}

export function toolRequest(tool, values) {
  const data = { tool_type: tool.type }
  tool.params.forEach((param, index) => {
    const value = values[tool.fields[index]]
    if (Array.isArray(value)) {
      const entries = listValues(value)
      if (entries.length) data[param] = entries
    } else if (value != null && String(value).trim()) {
      data[param] = String(value)
        .split(',')
        .map((part) => part.trim())
        .join(',')
    }
  })
  return data
}
