import dayjs from 'dayjs'

// 解析 getData 响应中的报表结果：名称数组 items[0]、指标数组 items[1]、汇总 sum、总数 total
export function parseReportResult(res: any) {
  const result = res?.body?.data?.[0]?.result
  return {
    result,
    total: result?.total ?? 0,
    sum: (result?.sum?.[0] || []) as any[],
    names: (result?.items?.[0] || []) as any[],
    rows: (result?.items?.[1] || []) as any[][],
  }
}

// 默认统计日期：本月 1 号至昨日
export function getDefaultDateRange(): [string, string] {
  return [
    dayjs().startOf('month').format('YYYYMMDD'),
    dayjs().subtract(1, 'day').format('YYYYMMDD'),
  ]
}

// 按指标降序排序表格行（区域分布用）
export function sortByMetric(rows: any[], key: string): any[] {
  return rows.sort((a, b) => (a[key] > b[key] ? -1 : 1))
}
