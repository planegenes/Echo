import { useEffect, useMemo, useRef, useState } from 'react'
import { useAtomValue, useStore } from 'jotai'
import { CalendarPlus, ChevronLeft, ChevronRight, Coins } from 'lucide-react'
import { dayLogsAtom, repairDateOnCalendar } from '@/store/dailyStreak'
import { pointsAtom } from '@/store/points'
import {
  canRepairDate,
  DAILY_BULK7_REPAIR_COST,
  DAILY_BULK_REPAIR_COST,
  dayStatus,
  formatLocalDate,
  getMonthCalendar,
  getMonthStats,
  repairCostFor,
  repairKindFor,
} from '@/lib/dailyStreak'
import { cn } from '@/lib/utils'
import { STATUS_LABEL, STATUS_STYLE, WEEKDAYS } from '@/components/calendarStyles'
import { RepairConfirmPopup } from '@/components/RepairConfirmPopup'
import { BulkRepairDialog } from '@/components/BulkRepairDialog'
import { Button } from '@/components/ui/button'
import { useLongPress } from '@/hooks/useLongPress'

export interface CalendarPopoverProps {
  /** 触发区域（顶栏连胜按钮） */
  trigger: React.ReactNode
}

/**
 * 顶栏连胜处 hover 弹出的当月打卡日历
 * - 绿色 = 完整打卡；蓝色 = 积分修复打卡；黄色 = 答题未完成；灰色 = 未答题
 * - 支持切换月份查看历史记录
 * - 可连胜激冻的日期（其后直到昨天都已打卡）带虚线框，点击消耗积分（昨天且前天已打卡 233、其余 648）
 * - 鼠标移出整个区域（含触发按钮与面板）时面板与补签弹窗一并关闭
 */
export function CalendarPopover({ trigger }: CalendarPopoverProps) {
  const store = useStore()
  const logs = useAtomValue(dayLogsAtom)
  const today = formatLocalDate()
  const now = new Date()
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  /** 批量补签弹窗开关 */
  const [bulkOpen, setBulkOpen] = useState(false)
  /** 待确认连胜激冻的日期与锚点 */
  const [pendingRepair, setPendingRepair] = useState<{
    date: string
    x: number
    y: number
  } | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)

  // 移动端无 hover：长按连胜天数打开当月日历（短按仍由触发器 onClick 打开年日历）
  const longPressHandlers = useLongPress(() => setOpen(true))

  // 点击容器外部时关闭面板
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      // 批量补签弹窗通过 Portal 渲染到 body，不属于 rootRef：
      // 在弹窗（role=dialog）内的点击不应视为「点击外部」，否则日历会提前关闭
      if (target?.closest('[role="dialog"]')) return
      if (!rootRef.current?.contains(target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const cells = useMemo(
    () => getMonthCalendar(logs, year, month, today),
    [logs, year, month, today],
  )
  const stats = useMemo(
    () => getMonthStats(logs, year, month, today),
    [logs, year, month, today],
  )

  const goPrev = () => {
    if (month === 1) {
      setYear(year - 1)
      setMonth(12)
    } else {
      setMonth(month - 1)
    }
  }
  const goNext = () => {
    if (month === 12) {
      setYear(year + 1)
      setMonth(1)
    } else {
      setMonth(month + 1)
    }
  }

  /** 点击可激冻/补签日期：在点击位置弹出确认 */
  const handleRepair = (e: React.MouseEvent, date: string) => {
    setPendingRepair({ date, x: e.clientX, y: e.clientY })
  }

  const confirmRepair = () => {
    if (pendingRepair) repairDateOnCalendar(store, pendingRepair.date)
    setPendingRepair(null)
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        // 批量补签弹窗在 body 下（不在本容器内），鼠标移入弹窗会触发 mouseleave：
        // 弹窗打开期间保持日历面板可见，避免移至弹窗时日历消失
        if (bulkOpen) return
        setOpen(false)
        setPendingRepair(null)
      }}
      {...longPressHandlers}
    >
      {trigger}

      {open && (
        <div className="absolute right-0 top-full z-50">
          <div className="h-2" />
          <div className="w-72 max-w-[calc(100vw-2rem)] rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg animate-in fade-in zoom-in-95 duration-100">
            {/* 标题 + 月份切换 */}
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={goPrev}
                aria-label="上个月"
                className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold">
                {year} 年 {month} 月
              </span>
              <button
                type="button"
                onClick={goNext}
                aria-label="下个月"
                className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* 日历网格（周一开头） */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((w) => (
                <span key={w} className="pb-0.5 text-xs text-muted-foreground">
                  {w}
                </span>
              ))}
              {cells.map((cell, i) => {
                if (cell.dayOfMonth === 0) return <span key={`pad-${i}`} />
                const status = dayStatus(cell.log)
                const isFuture = cell.date > today
                const repairable =
                  !isFuture && canRepairDate(logs, cell.date, today)
                const cost = repairCostFor(logs, cell.date, today)
                const isFreeze = repairKindFor(logs, cell.date, today) === 'freeze'
                const label = isFreeze ? '连胜激冻' : '补签'
                const title = repairable
                  ? `${month} 月 ${cell.dayOfMonth} 日 · 未打卡，点击${label}（-${cost} 积分）`
                  : status === 'none'
                    ? `${month} 月 ${cell.dayOfMonth} 日`
                    : `${month} 月 ${cell.dayOfMonth} 日 · ${
                        status === 'freeze' ||
                        status === 'repair' ||
                        status === 'bulk'
                          ? `${STATUS_LABEL[status]}（-${cell.log?.pointsSpent ?? 0} 积分）`
                          : STATUS_LABEL[status]
                      }`
                return (
                  <button
                    key={cell.date}
                    type="button"
                    title={title}
                    disabled={!repairable}
                    onClick={(e) => handleRepair(e, cell.date)}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-md text-xs font-medium',
                      STATUS_STYLE[status],
                      cell.isToday &&
                        'ring-2 ring-ring ring-offset-1 ring-offset-popover',
                      isFuture && 'opacity-40',
                      repairable &&
                        'cursor-pointer ring-1 ring-dashed hover:ring-2',
                      repairable &&
                        (isFreeze
                          ? 'ring-amber-400'
                          : 'ring-sky-400'),
                    )}
                  >
                    {cell.dayOfMonth}
                  </button>
                )
              })}
            </div>

            {/* 图例 + 统计 */}
            <div className="mt-3 border-t pt-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  正常 {stats.completedDays}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />
                  激冻 {stats.freezeDays}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                  补签 {stats.repairDays}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
                  批量补签 {stats.bulkDays}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                  取消 {stats.canceledDays}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                  未完成 {stats.answeredOnlyDays}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-muted" />
                  未答 {stats.missedDays}
                </span>
              </div>
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                本月消耗积分 {stats.pointsSpent}
                <Coins className="h-3.5 w-3.5 text-amber-500" />
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm ring-1 ring-dashed ring-amber-400" />
                  连胜激冻 233
                  <Coins className="h-3.5 w-3.5 text-amber-500" />
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm ring-1 ring-dashed ring-sky-400" />
                  补签 648
                  <Coins className="h-3.5 w-3.5 text-amber-500" />
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 w-full"
                onClick={() => setBulkOpen(true)}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                批量补签（整月 {DAILY_BULK_REPAIR_COST} / 7 天 {DAILY_BULK7_REPAIR_COST}）
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 批量补签弹窗（Portal 到 body，不受面板鼠标移出关闭影响） */}
      <BulkRepairDialog
        open={bulkOpen}
        onOpenChange={(o) => {
          setBulkOpen(o)
          // 弹窗期间 mouseleave 被跳过，关闭后若指针不在面板内则一并收起日历
          if (!o && !rootRef.current?.matches(':hover')) setOpen(false)
        }}
      />

      {/* 连胜激冻确认弹窗 */}
      {pendingRepair && (
        <RepairConfirmPopup
          x={pendingRepair.x}
          y={pendingRepair.y}
          date={pendingRepair.date}
          cost={repairCostFor(logs, pendingRepair.date, today)}
          canAfford={() =>
            store.get(pointsAtom).points >=
            repairCostFor(logs, pendingRepair.date, today)
          }
          onConfirm={confirmRepair}
          onCancel={() => setPendingRepair(null)}
        />
      )}
    </div>
  )
}
