export interface ActivityItem {
  id: string
  name: string
  keyword: string
}

export interface ProjectConfig {
  userName?: string
  accessToken?: string
  activities: Record<string, ActivityItem[]>
}

const EMPTY_CONFIG: ProjectConfig = { activities: {} }

let cached: Promise<ProjectConfig> | null = null

// 空字符串凭证视为缺省，避免默认配置触发无效校验
function parseConfig(raw: any): ProjectConfig {
  const pick = (v: any) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const rawActivities = raw?.activities && typeof raw.activities === 'object' ? raw.activities : {}
  const activities: Record<string, ActivityItem[]> = {}
  Object.keys(rawActivities).forEach((siteId) => {
    if (!Array.isArray(rawActivities[siteId])) return
    const list = rawActivities[siteId]
      .map((a: any) => ({
        id: String(a?.id ?? ''),
        name: String(a?.name ?? ''),
        keyword: String(a?.keyword ?? ''),
      }))
      .filter((a: any) => a.name && a.keyword)
    if (list.length) activities[String(siteId)] = list
  })
  return {
    userName: pick(raw?.userName),
    accessToken: pick(raw?.accessToken),
    activities,
  }
}

// 模块级缓存：成功失败都只加载一次，失败降级为空配置
export function loadProjectConfig(): Promise<ProjectConfig> {
  if (!cached) {
    cached = fetch(`${process.env.BASE_URL}project-config.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`project-config fetch failed: ${res.status}`)
        return res.json()
      })
      .then(parseConfig)
      .catch(() => EMPTY_CONFIG)
  }
  return cached
}

// 取指定站点（当前站点）的活动列表；未配置返回空数组
export function getSiteActivities(config: ProjectConfig, siteId: number | string): ActivityItem[] {
  return config.activities[String(siteId)] || []
}
