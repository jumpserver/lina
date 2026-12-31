// Shared picker order. Match the catalogue name, not just the type: Gateway
// and VirtualAppHost, for example, also have type "linux".
const commonPlatforms = [
  'Linux',
  'Windows',
  'MySQL',
  'Oracle',
  'SQLServer',
  'PostgreSQL',
  'MongoDB',
  'Redis',
  'MariaDB',
  'Kubernetes',
  'Cisco',
  'Vmware-vSphere',
  'Windows Active Directory',
  'Website',
  'macOS',
  'Unix',
  'Huawei',
  'H3C',
  'General',
  'DB2',
  'ClickHouse',
  'Windows-RDP',
  'Windows-TLS',
  'Redis6+',
  'Redis-Cluster',
  'Redis-Cluster-ACL',
  'Gateway',
  'RemoteAppHost',
  'VirtualAppHost',
  'AIX',
  'BSD',
  'OceanBase-MySQL',
  'OceanBase-Oracle',
  'Dameng',
  'ChatGPT'
]

const priorities = new Map(commonPlatforms.map((name, index) => [name.toLowerCase(), index]))
const priority = ({ name }) => priorities.get(name?.toLowerCase()) ?? priorities.size

export function orderPlatformOptions(platforms) {
  // Keep unlisted and custom platforms in their original relative order.
  return [...platforms].sort((a, b) => priority(a) - priority(b))
}
