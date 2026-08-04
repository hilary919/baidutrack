export interface ActivityItem {
  id: string
  name: string
  keyword: string
}

export interface ActivityConfig {
  userName?: string
  accessToken?: string
  activities: ActivityItem[]
}

const EMPTY_CONFIG: ActivityConfig = { activities: [] }

let cached: Promise<ActivityConfig> | null = null

// 空字符串凭证视为缺省，避免默认配置触发无效校验
function parseConfig(raw: any): ActivityConfig {
  const pick = (v: any) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const activities = Array.isArray(raw?.activities) ? raw.activities : []
  return {
    userName: pick(raw?.userName),
    accessToken: pick(raw?.accessToken),
    activities: activities
      .map((a: any) => ({
        id: String(a?.id ?? ''),
        name: String(a?.name ?? ''),
        keyword: String(a?.keyword ?? ''),
      }))
      .filter((a: any) => a.name && a.keyword),
  }
}

// 模块级缓存：成功失败都只加载一次，失败降级为空配置
export function loadActivityConfig(): Promise<ActivityConfig> {
  if (!cached) {
    cached = fetch(`${process.env.BASE_URL}activity-config.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`activity-config fetch failed: ${res.status}`)
        return res.json()
      })
      .then(parseConfig)
      .catch(() => EMPTY_CONFIG)
  }
  return cached
}
