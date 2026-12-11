/**
 * 积分与连续答对逻辑（纯函数）
 * - 答对奖励：初始 5，每连续答对一道 +1，上限 10
 * - 连续答对计数在每日凌晨 4 点之后失效（视为「新一天」）
 */

/** 连续答对「新一天」的分界小时 */
const STREAK_RESET_HOUR = 4

/** 答对奖励的初始值与上限 */
const REWARD_BASE = 5
const REWARD_CAP = 10

/** 计算当前时刻所处的「4 点日」起点时间戳（毫秒） */
export function getDayStart4AM(now: number = Date.now()): number {
  const d = new Date(now)
  d.setHours(STREAK_RESET_HOUR, 0, 0, 0)
  // 若当前在 0~4 点之间，则「新一天」从昨天的 4 点开始
  if (now < d.getTime()) {
    d.setDate(d.getDate() - 1)
  }
  return d.getTime()
}

/** 根据连续答对数量计算本次得分（5 起，每连对 +1，上限 10） */
export function rewardForStreak(streak: number): number {
  return Math.min(REWARD_BASE + (streak - 1), REWARD_CAP)
}

/** 判断连续答对是否仍有效（上次答对时间在同一「4 点日」内） */
export function isStreakValid(
  lastCorrectAt: number | null,
  now: number = Date.now(),
): boolean {
  if (lastCorrectAt == null) return false
  return lastCorrectAt >= getDayStart4AM(now)
}

// ===== 额外分（速度奖励） =====

/** 额外分窗口：题目出现后该时长（毫秒）内答对可获额外分 */
export const BONUS_WINDOW_MS = 6000

/** 额外分档位：耗时上限（毫秒）→ 额外分 */
export const BONUS_TIERS: ReadonlyArray<{ maxMs: number; bonus: number }> = [
  { maxMs: 1000, bonus: 3 },
  { maxMs: 3000, bonus: 2 },
  { maxMs: 6000, bonus: 1 },
]

/**
 * 一次判题的结果（用于展示 perfect / good / bad）
 */
export interface AnswerFeedbackData {
  correct: boolean
  /** 额外分（0~3） */
  bonus: number
  /** 作答耗时（毫秒） */
  elapsedMs: number
}

/**
 * 根据作答耗时计算额外分：
 * - 0~1s → 3 分；1~3s → 2 分；3~6s → 1 分；超过 6 秒 → 0 分
 */
export function bonusForElapsed(elapsedMs: number): number {
  for (const tier of BONUS_TIERS) {
    if (elapsedMs <= tier.maxMs) return tier.bonus
  }
  return 0
}

// ===== 连击（combo） =====

/** 连击额外分达到上限所需的连对次数（reward 封顶时为 REWARD_CAP） */
export const COMBO_CAP_STREAK = REWARD_CAP - REWARD_BASE + 1

/**
 * 连击条进度（0~1）：
 * - 连对 1 次起增长，到 COMBO_CAP_STREAK 次时满格
 * - 额外分已达上限（reward 封顶）后数字仍可继续上涨，但进度条不再增长
 */
export function comboProgress(streak: number): number {
  if (streak <= 0) return 0
  return Math.min(streak, COMBO_CAP_STREAK) / COMBO_CAP_STREAK
}
