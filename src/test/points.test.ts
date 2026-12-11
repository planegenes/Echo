import { describe, expect, it } from 'vitest'
import {
  BONUS_WINDOW_MS,
  COMBO_CAP_STREAK,
  bonusForElapsed,
  comboProgress,
  getDayStart4AM,
  isStreakValid,
  rewardForStreak,
} from '@/lib/points'

describe('rewardForStreak', () => {
  it('初始 5 分，每连对 +1，上限 10', () => {
    expect(rewardForStreak(1)).toBe(5)
    expect(rewardForStreak(2)).toBe(6)
    expect(rewardForStreak(3)).toBe(7)
    expect(rewardForStreak(4)).toBe(8)
    expect(rewardForStreak(5)).toBe(9)
    expect(rewardForStreak(6)).toBe(10)
    expect(rewardForStreak(7)).toBe(10)
    expect(rewardForStreak(100)).toBe(10)
  })
})

describe('bonusForElapsed', () => {
  it('0~1s → 3 分，1~3s → 2 分，3~6s → 1 分，超时 → 0 分', () => {
    expect(bonusForElapsed(0)).toBe(3)
    expect(bonusForElapsed(500)).toBe(3)
    expect(bonusForElapsed(1000)).toBe(3)
    expect(bonusForElapsed(1001)).toBe(2)
    expect(bonusForElapsed(3000)).toBe(2)
    expect(bonusForElapsed(3001)).toBe(1)
    expect(bonusForElapsed(BONUS_WINDOW_MS)).toBe(1)
    expect(bonusForElapsed(BONUS_WINDOW_MS + 1)).toBe(0)
    expect(bonusForElapsed(60000)).toBe(0)
  })
})

describe('comboProgress', () => {
  it('连击额外分满格（6 次）后进度条不再增长', () => {
    expect(COMBO_CAP_STREAK).toBe(6)
    expect(comboProgress(0)).toBe(0)
    expect(comboProgress(1)).toBeCloseTo(1 / 6)
    expect(comboProgress(3)).toBeCloseTo(0.5)
    expect(comboProgress(6)).toBe(1)
    expect(comboProgress(7)).toBe(1)
    expect(comboProgress(100)).toBe(1)
  })
})

describe('getDayStart4AM', () => {
  it('凌晨 4 点之前，起点是昨天 4 点', () => {
    const now = new Date(2024, 0, 15, 3, 0, 0).getTime()
    const dayStart = new Date(2024, 0, 14, 4, 0, 0).getTime()
    expect(getDayStart4AM(now)).toBe(dayStart)
  })

  it('凌晨 4 点及之后，起点是当天 4 点', () => {
    const at4 = new Date(2024, 0, 15, 4, 0, 0).getTime()
    expect(getDayStart4AM(at4)).toBe(at4)

    const late = new Date(2024, 0, 15, 23, 59, 59).getTime()
    expect(getDayStart4AM(late)).toBe(at4)
  })
})

describe('isStreakValid', () => {
  it('无上次答对时间 → 失效', () => {
    expect(isStreakValid(null)).toBe(false)
  })

  it('同一 4 点日内 → 有效', () => {
    const last = new Date(2024, 0, 15, 4, 0, 0).getTime()
    const now = new Date(2024, 0, 15, 5, 0, 0).getTime()
    expect(isStreakValid(last, now)).toBe(true)
  })

  it('跨过凌晨 4 点 → 失效', () => {
    const last = new Date(2024, 0, 15, 3, 59, 59).getTime()
    const now = new Date(2024, 0, 15, 4, 0, 0).getTime()
    expect(isStreakValid(last, now)).toBe(false)
  })
})
