import { Flame } from 'lucide-react'
import { cn } from '@/lib/utils'
import { COMBO_CAP_STREAK, comboProgress, rewardForStreak } from '@/lib/points'

export interface ComboBarProps {
  /** 当前连对次数 */
  streak: number
  /** 紧凑模式（移动端） */
  compact?: boolean
  className?: string
}

/** 连击条格子总数 = 连击奖励封顶所需连对次数 */
const CELL_COUNT = COMBO_CAP_STREAK

/** 色阶两端（色相）：黄 → 红 */
const HUE_FROM = 45
const HUE_TO = 0

/**
 * 第 i 个格子的亮起颜色：在黄→红色相区间内均匀分布，
 * 因此每个格子的颜色互不相同（与格子总数无关，任意数量都成立）
 */
function cellColor(i: number): string {
  const ratio = CELL_COUNT <= 1 ? 0 : i / (CELL_COUNT - 1)
  const hue = Math.round(HUE_FROM + (HUE_TO - HUE_FROM) * ratio)
  // 前段偏亮、后段偏深，让相邻格子在色相之外也有明度区分
  const lightness = 52 - ratio * 10
  return `hsl(${hue} 92% ${lightness}%)`
}

/** 未点亮格子的淡灰色 */
const OFF_COLOR = 'var(--muted-foreground)'

/**
 * 连击条（combo）
 * - 数字为当前连对次数
 * - 右侧为多个格子，每格颜色不同：已达成（亮起）显示各自颜色，未达成为淡灰色
 * - 亮起格数 = min(连对数, 格子总数)：连击奖励封顶后数字继续上涨，但格子不再增加
 */
export function ComboBar({ streak, compact, className }: ComboBarProps) {
  // 复用 comboProgress（封顶后返回 1）换算为亮起格数，避免多处维护封顶逻辑
  const lit = Math.round(comboProgress(streak) * CELL_COUNT)
  const active = streak > 0
  const capped = streak >= CELL_COUNT
  const reward = active ? rewardForStreak(streak) : 0

  return (
    <div
      className={cn(
        'flex items-center gap-1.5',
        compact ? 'text-xs' : 'text-sm',
        className,
      )}
      title={
        active
          ? `连击 ${streak} 次 · 本题基础奖励 ${reward} 分${
              capped ? '（连击奖励已达上限）' : ''
            }`
          : '连击条：连续答对可提升积分奖励'
      }
      aria-label={`连击 ${streak} 次`}
    >
      <Flame
        className={cn(
          'shrink-0 transition-colors',
          compact ? 'h-3.5 w-3.5' : 'h-4 w-4',
          active ? 'text-orange-500' : 'text-muted-foreground',
        )}
      />
      <span
        className={cn(
          'shrink-0 font-semibold tabular-nums transition-colors',
          active ? 'text-orange-500' : 'text-muted-foreground',
        )}
      >
        {streak}
      </span>
      {/* 连击格子：每格独立颜色，未点亮为淡灰（用 opacity 控制底色浓淡） */}
      <span
        className={cn('flex items-center', compact ? 'gap-[2px]' : 'gap-1')}
        aria-hidden="true"
      >
        {Array.from({ length: CELL_COUNT }, (_, i) => {
          const on = i < lit
          return (
            <span
              key={i}
              className={cn(
                'rounded-[2px] transition-all duration-200',
                compact ? 'h-2.5 w-1' : 'h-3 w-2',
                // 恰为当前进度的那一格加描边，视觉上标出「进行到第几格」
                i === lit - 1 && 'ring-1 ring-foreground/25',
              )}
              style={{
                backgroundColor: on ? cellColor(i) : OFF_COLOR,
                // 未点亮：淡灰且半透明
                opacity: on ? 1 : 0.18,
              }}
            />
          )
        })}
      </span>
    </div>
  )
}
