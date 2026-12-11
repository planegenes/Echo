import { describe, expect, it } from 'vitest'
import {
  BULK7_MAX_DAYS,
  DAILY_BULK7_REPAIR_COST,
  DAILY_BULK_REPAIR_COST,
  DAILY_REPAIR_COST,
  DAILY_STREAK_REPAIR_COST,
  DAILY_TARGET,
  dayBeforeYesterdayStr,
  dayStatus,
  deriveStreakDays,
  estimateSplitCost,
  formatLocalDate,
  getMonthStats,
  missingDatesInMonth,
  prevDate,
  recordDailyCorrect,
  sumSingleRepairCost,
  upsertDayLog,
  yesterdayStr,
  type DailyStreakState,
  type DayLog,
  type DayLogs,
} from '@/lib/dailyStreak'

function emptyState(): DailyStreakState {
  return { todayCorrect: 0, countDate: null }
}

function mkLog(date: string, patch: Partial<DayLog> = {}): DayLog {
  return {
    date,
    answered: false,
    completed: false,
    pointsSpent: 0,
    ...patch,
  }
}

describe('日期工具', () => {
  it('formatLocalDate 输出 YYYY-MM-DD', () => {
    expect(formatLocalDate(new Date(2024, 0, 5))).toBe('2024-01-05')
  })

  it('prevDate / yesterdayStr / dayBeforeYesterdayStr', () => {
    expect(prevDate('2024-01-15')).toBe('2024-01-14')
    expect(yesterdayStr('2024-01-15')).toBe('2024-01-14')
    expect(dayBeforeYesterdayStr('2024-01-15')).toBe('2024-01-13')
  })
})

describe('recordDailyCorrect', () => {
  it('未达目标时不触发完成', () => {
    const now = new Date(2024, 0, 15, 12, 0, 0).getTime()
    const { state, reachedTarget } = recordDailyCorrect(emptyState(), now)
    expect(state).toEqual({ todayCorrect: 1, countDate: '2024-01-15' })
    expect(reachedTarget).toBe(false)
  })

  it('达到每日目标后 reachedTarget = true', () => {
    let state = emptyState()
    const now = new Date(2024, 0, 15, 12, 0, 0).getTime()
    let reached = false
    for (let i = 0; i < DAILY_TARGET; i++) {
      const r = recordDailyCorrect(state, now)
      state = r.state
      reached = r.reachedTarget
    }
    expect(state.todayCorrect).toBe(DAILY_TARGET)
    expect(reached).toBe(true)
  })

  it('跨天重置今日计数', () => {
    const state: DailyStreakState = { todayCorrect: 5, countDate: '2024-01-14' }
    const now = new Date(2024, 0, 15, 12, 0, 0).getTime()
    const r = recordDailyCorrect(state, now)
    expect(r.state).toEqual({ todayCorrect: 1, countDate: '2024-01-15' })
    expect(r.reachedTarget).toBe(false)
  })
})

describe('upsertDayLog', () => {
  it('新建记录并填充默认值', () => {
    const logs = upsertDayLog({}, '2024-01-15', { answered: true })
    expect(logs['2024-01-15']).toEqual(mkLog('2024-01-15', { answered: true }))
  })

  it('合并更新保留已有字段', () => {
    let logs = upsertDayLog({}, '2024-01-15', { answered: true })
    logs = upsertDayLog(logs, '2024-01-15', { completed: true })
    expect(logs['2024-01-15']).toEqual(
      mkLog('2024-01-15', { answered: true, completed: true }),
    )
  })
})

describe('dayStatus', () => {
  it('状态优先级：激冻/补签 > 完成 > 答题 > 无', () => {
    expect(dayStatus(undefined)).toBe('none')
    expect(dayStatus(mkLog('2024-01-15', { answered: true }))).toBe('answered')
    expect(dayStatus(mkLog('2024-01-15', { completed: true }))).toBe('completed')
    expect(
      dayStatus(mkLog('2024-01-15', { completed: true, repairType: 'freeze' })),
    ).toBe('freeze')
    expect(
      dayStatus(mkLog('2024-01-15', { completed: true, repairType: 'repair' })),
    ).toBe('repair')
    expect(
      dayStatus(mkLog('2024-01-15', { completed: true, repairType: 'bulk' })),
    ).toBe('bulk')
    // 旧数据兼容：repaired=true 无 repairType，按 pointsSpent 推断
    const legacy = {
      completed: true,
      pointsSpent: 233,
      repaired: true,
    } as unknown as DayLog
    expect(dayStatus(legacy)).toBe('freeze')
    const legacy2 = {
      completed: true,
      pointsSpent: 648,
      repaired: true,
    } as unknown as DayLog
    expect(dayStatus(legacy2)).toBe('repair')
  })
})

describe('deriveStreakDays', () => {
  const done = (date: string): DayLogs => ({
    [date]: mkLog(date, { answered: true, completed: true }),
  })

  it('空日志 → 0', () => {
    expect(deriveStreakDays({}, '2024-01-15')).toBe(0)
  })

  it('今天完成 → 从今天往回数', () => {
    const logs: DayLogs = {
      ...done('2024-01-13'),
      ...done('2024-01-14'),
      ...done('2024-01-15'),
    }
    expect(deriveStreakDays(logs, '2024-01-15')).toBe(3)
  })

  it('今天未完成但昨天完成 → 从昨天往回数', () => {
    const logs: DayLogs = {
      ...done('2024-01-13'),
      ...done('2024-01-14'),
    }
    expect(deriveStreakDays(logs, '2024-01-15')).toBe(2)
  })

  it('中间断一天则中断', () => {
    const logs: DayLogs = {
      ...done('2024-01-13'),
      ...done('2024-01-15'),
    }
    expect(deriveStreakDays(logs, '2024-01-15')).toBe(1)
  })

  it('前天完成但昨天没完成 → 已断', () => {
    const logs = done('2024-01-13')
    expect(deriveStreakDays(logs, '2024-01-15')).toBe(0)
  })

  it('激冻/补签打卡（completed + repairType）同样计入连胜', () => {
    const logs: DayLogs = {
      ...done('2024-01-14'),
      '2024-01-15': mkLog('2024-01-15', {
        completed: true,
        repairType: 'freeze',
        pointsSpent: 233,
      }),
    }
    expect(deriveStreakDays(logs, '2024-01-15')).toBe(2)
  })
})

describe('getMonthStats', () => {
  it('统计当月各类天数与积分消耗', () => {
    const logs: DayLogs = {
      '2024-01-01': mkLog('2024-01-01', {
        answered: true,
        completed: true,
      }),
      '2024-01-02': mkLog('2024-01-02', {
        completed: true,
        repairType: 'freeze',
        pointsSpent: 233,
      }),
      '2024-01-03': mkLog('2024-01-03', { answered: true }),
      '2024-01-04': mkLog('2024-01-04', {
        completed: true,
        repairType: 'bulk',
        pointsSpent: 13520,
      }),
    }
    // 2024-01-15 是今天：1~14 为过去，15 为今天，16~31 为未来
    const stats = getMonthStats(logs, 2024, 1, '2024-01-15')
    expect(stats.completedDays).toBe(3)
    expect(stats.freezeDays).toBe(1)
    expect(stats.repairDays).toBe(0)
    expect(stats.bulkDays).toBe(1)
    expect(stats.answeredOnlyDays).toBe(1)
    expect(stats.pointsSpent).toBe(233 + 13520)
    // 过去 14 天中 4 天有记录 → 10 天未答题（今天 15 不算 missed）
    expect(stats.missedDays).toBe(10)
  })

  it('未来日期不计入未答题', () => {
    const stats = getMonthStats({}, 2024, 1, '2024-01-15')
    expect(stats.missedDays).toBe(14)
    expect(stats.completedDays).toBe(0)
  })
})

describe('missingDatesInMonth', () => {
  it('只列出今天之前且未完成的日期', () => {
    const logs: DayLogs = {
      '2024-01-01': mkLog('2024-01-01', { completed: true }),
      '2024-01-02': mkLog('2024-01-02', { answered: true }),
    }
    const dates = missingDatesInMonth(logs, 2024, 1, '2024-01-04')
    // 1 已完成、2 已答（视为未完成打卡）、3 未答；4 为今天不算
    expect(dates).toEqual(['2024-01-02', '2024-01-03'])
  })

  it('整月缺卡数量与 BULK 价格常量匹配', () => {
    const dates = missingDatesInMonth({}, 2024, 1, '2024-02-01')
    expect(dates).toHaveLength(31)
    expect(BULK7_MAX_DAYS).toBe(7)
    expect(DAILY_BULK7_REPAIR_COST).toBe(4433)
    expect(DAILY_BULK_REPAIR_COST).toBe(13520)
  })
})

describe('sumSingleRepairCost', () => {
  it('逐日按补签 648 计费；昨天且前天已打卡则为连胜激冻 233', () => {
    const today = '2024-01-10'
    const logs: DayLogs = {
      // 前天已完成 → 昨天可算连胜激冻（233）
      '2024-01-08': mkLog('2024-01-08', { completed: true }),
    }
    const yesterday = yesterdayStr(today)
    const older = '2024-01-05'
    expect(sumSingleRepairCost(logs, [older], today)).toBe(DAILY_REPAIR_COST)
    expect(sumSingleRepairCost(logs, [yesterday], today)).toBe(
      DAILY_STREAK_REPAIR_COST,
    )
    // 两种混合：648 + 233
    expect(sumSingleRepairCost(logs, [older, yesterday], today)).toBe(
      DAILY_REPAIR_COST + DAILY_STREAK_REPAIR_COST,
    )
  })

  it('空数组为 0', () => {
    expect(sumSingleRepairCost({}, [], '2024-01-10')).toBe(0)
  })
})

describe('estimateSplitCost', () => {
  const today = '2024-02-01'
  // 2024-01 共 31 天，全部缺卡
  const monthDates = missingDatesInMonth({}, 2024, 1, today)

  it('week：全部逐日单独补签之和', () => {
    const dates = monthDates.slice(-7)
    const est = estimateSplitCost({}, dates, 'week', today)
    expect(est.packs).toBe(0)
    expect(est.singles).toBe(7)
    expect(est.cost).toBe(7 * DAILY_REPAIR_COST)
  })

  it('month：按 7 天包分组 + 零头逐日补签', () => {
    const est = estimateSplitCost({}, monthDates, 'month', today)
    // 31 天 = 4 个 7 天包（28 天）+ 3 天零头
    expect(est.packs).toBe(Math.floor(31 / BULK7_MAX_DAYS))
    expect(est.singles).toBe(31 % BULK7_MAX_DAYS)
    expect(est.cost).toBe(4 * DAILY_BULK7_REPAIR_COST + 3 * DAILY_REPAIR_COST)
  })

  it('缺卡少于 7 天时整月包更贵，估算能提示省钱', () => {
    const dates = monthDates.slice(-5)
    const est = estimateSplitCost({}, dates, 'month', today)
    expect(est.packs).toBe(0)
    expect(est.singles).toBe(5)
    // 5 天逐日 648 = 3240，远低于整月包 13520
    expect(est.cost).toBeLessThan(DAILY_BULK_REPAIR_COST)
  })
})
