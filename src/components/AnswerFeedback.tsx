import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import {
  BONUS_TIERS,
  BONUS_WINDOW_MS,
  type AnswerFeedbackData,
} from '@/lib/points'

export type { AnswerFeedbackData }

/**
 * 额外分倒计时进度条
 * - 题目出现后从满格线性收缩到 0（6 秒）
 * - 颜色随剩余时间（即当前可得额外分档位）变化：
 *   剩余可拿 3 分（绿）→ 2 分（蓝）→ 1 分（琥珀）→ 无额外分（灰）
 * - 判定后停止计时（frozen），保留最后状态
 */
export function BonusTimerBar({
  startedAt,
  frozen,
  className,
}: {
  /** 题目出现的时间戳（毫秒） */
  startedAt: number | null
  /** 是否已停止计时（已判定） */
  frozen: boolean
  className?: string
}) {
  const [elapsed, setElapsed] = useState(0)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (startedAt == null) {
      setElapsed(0)
      return
    }
    if (frozen) return

    let cancelled = false
    const tick = () => {
      if (cancelled) return
      const e = Date.now() - startedAt
      setElapsed(e)
      if (e < BONUS_WINDOW_MS) {
        rafRef.current = requestAnimationFrame(tick)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    }
  }, [startedAt, frozen])

  // 判定后固定为判定瞬间的进度：由调用方通过 startedAt 与 elapsed 保持一致
  const used = Math.max(0, Math.min(elapsed, BONUS_WINDOW_MS))
  const remainRatio = 1 - used / BONUS_WINDOW_MS

  // 按剩余可拿额外分决定颜色
  const remainingTier = BONUS_TIERS.find((t) => used <= t.maxMs)
  const barClass = !remainingTier
    ? 'bg-muted-foreground/40'
    : remainingTier.bonus === 3
      ? 'bg-emerald-500'
      : remainingTier.bonus === 2
        ? 'bg-sky-500'
        : 'bg-amber-400'

  return (
    <span
      className={cn(
        'relative block h-1.5 w-full overflow-hidden rounded-full bg-muted',
        className,
      )}
      title={
        remainingTier
          ? `额外分剩余时间：约 ${Math.max(
              0,
              Math.ceil((BONUS_WINDOW_MS - used) / 100) / 10,
            )} 秒（可得 ${remainingTier.bonus} 分）`
          : '额外分已失效'
      }
      aria-hidden="true"
    >
      <span
        className={cn(
          'absolute inset-y-0 left-0 rounded-full',
          barClass,
          frozen ? '' : 'transition-[background-color] duration-200',
        )}
        style={{ width: `${Math.round(remainRatio * 100)}%` }}
      />
    </span>
  )
}

/** perfect 三档额外分对应的配色 */
const PERFECT_STYLE: Record<number, string> = {
  3: 'text-emerald-500',
  2: 'text-sky-500',
  1: 'text-amber-500',
}

/**
 * 答题结果文字反馈
 * - perfect：6 秒内答对且拿到额外分（三种颜色对应 3 / 2 / 1 分）
 * - good：答对但没有额外分（超过 6 秒）
 * - bad：答错
 */
export function AnswerFeedback({
  feedback,
  className,
}: {
  feedback: AnswerFeedbackData | null
  className?: string
}) {
  if (!feedback) {
    return (
      <span
        className={cn(
          'select-none text-sm font-semibold tracking-wide text-transparent',
          className,
        )}
        aria-hidden="true"
      >
        good
      </span>
    )
  }

  if (!feedback.correct) {
    return (
      <span
        className={cn(
          'select-none text-sm font-bold tracking-wide text-destructive animate-in fade-in zoom-in-95 duration-150',
          className,
        )}
      >
        bad
      </span>
    )
  }

  if (feedback.bonus > 0) {
    return (
      <span
        className={cn(
          'select-none text-sm font-bold tracking-wide animate-in fade-in zoom-in-95 duration-150',
          PERFECT_STYLE[feedback.bonus] ?? 'text-emerald-500',
          className,
        )}
        title={`额外分 +${feedback.bonus}（用时 ${(feedback.elapsedMs / 1000).toFixed(1)} 秒）`}
      >
        perfect
        <span className="ml-0.5 text-xs font-semibold">
          +{feedback.bonus}
        </span>
      </span>
    )
  }

  return (
    <span
      className={cn(
        'select-none text-sm font-bold tracking-wide text-muted-foreground animate-in fade-in zoom-in-95 duration-150',
        className,
      )}
      title={`本题用时 ${(feedback.elapsedMs / 1000).toFixed(1)} 秒，未获得额外分`}
    >
      good
    </span>
  )
}
