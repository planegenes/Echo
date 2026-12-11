import { useState } from 'react'
import { useAtomValue, useStore } from 'jotai'
import { CalendarPlus, Coins, CheckCircle2, AlertCircle, Info } from 'lucide-react'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { bulkRepairMonth, dayLogsAtom } from '@/store/dailyStreak'
import { pointsAtom } from '@/store/points'
import {
  BULK_SCOPE_META,
  estimateSplitCost,
  formatLocalDate,
  missingDatesInMonth,
  selectBulkRepairDates,
  type BulkRepairResult,
  type BulkRepairScope,
} from '@/lib/dailyStreak'
import { cn } from '@/lib/utils'

export interface BulkRepairDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * 批量补签弹窗，两种范围：
 * - 整月（13520 积分）：把所选月份（当月或之前）今天之前的所有未打卡日期标记为批量补签
 * - 7 天（4433 积分）：从最近的缺卡日期往回，最多补 7 天
 * 补签结果在日历中以紫色区分。
 */
export function BulkRepairDialog({ open, onOpenChange }: BulkRepairDialogProps) {
  const store = useStore()
  const logs = useAtomValue(dayLogsAtom)
  const points = useAtomValue(pointsAtom)

  const todayStr = formatLocalDate()
  const currentYear = new Date().getFullYear()
  const currentMonth = new Date().getMonth() + 1

  const [year, setYear] = useState(currentYear)
  const [month, setMonth] = useState(currentMonth)
  const [scope, setScope] = useState<BulkRepairScope>('month')
  const [result, setResult] = useState<BulkRepairResult | null>(null)

  // 年份范围：最早有日志的年份 ~ 当前年
  let minYear = currentYear
  for (const date of Object.keys(logs)) {
    const y = Number(date.slice(0, 4))
    if (y < minYear) minYear = y
  }
  const years: number[] = []
  for (let y = currentYear; y >= minYear; y--) years.push(y)

  // 目标月内「今天之前」且未完成打卡的日期
  const missing = missingDatesInMonth(logs, year, month, todayStr)
  const meta = BULK_SCOPE_META[scope]
  const willRepair = selectBulkRepairDates(missing, scope)
  const repairCount = willRepair.length

  // 预期花费：若不用本档打包价，改为分次补签（7 天包 + 零头单日 / 全部逐日）需要多少积分
  // （逐日价已计入连胜激冻 233 与补签 648 的差异）
  const estimate = estimateSplitCost(logs, willRepair, scope, todayStr)
  const saving = meta.cost - estimate.cost
  const showSavingHint = repairCount > 0 && saving > 0

  const isFuture =
    year > currentYear || (year === currentYear && month > currentMonth)
  const affordable = points.points >= meta.cost
  const canConfirm = !isFuture && repairCount > 0 && affordable

  const reset = () => setResult(null)

  const handleOpenChange = (o: boolean) => {
    onOpenChange(o)
    if (!o) reset()
  }

  const handleConfirm = () => {
    setResult(bulkRepairMonth(store, year, month, scope))
  }

  const scopeOrder: BulkRepairScope[] = ['month', 'week']

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CalendarPlus className="h-5 w-5 text-primary" />
          批量补签
        </DialogTitle>
        <DialogDescription>
          消耗积分，将所选月份（当月或之前）中今天之前的未打卡日期标记为「批量补签」（紫色）。
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {/* 补签范围 */}
        <div className="grid grid-cols-2 gap-2">
          {scopeOrder.map((s) => {
            const m = BULK_SCOPE_META[s]
            const active = scope === s
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setScope(s)
                  reset()
                }}
                className={cn(
                  'rounded-md border px-3 py-2 text-left text-sm transition-colors',
                  active
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/40 hover:bg-accent/30',
                )}
              >
                <span className="block font-medium">{m.label}</span>
                <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                  {m.cost} 积分
                  <Coins className="h-3 w-3 text-amber-500" />
                </span>
              </button>
            )
          })}
        </div>

        {/* 年月选择 */}
        <div className="flex items-center gap-2">
          <Select
            value={String(year)}
            onChange={(v) => {
              setYear(Number(v))
              reset()
            }}
            options={years.map((y) => ({ value: String(y), label: `${y} 年` }))}
            placeholder="选择年份"
            className="flex-1"
          />
          <Select
            value={String(month)}
            onChange={(v) => {
              setMonth(Number(v))
              reset()
            }}
            options={Array.from({ length: 12 }, (_, i) => ({
              value: String(i + 1),
              label: `${i + 1} 月`,
              disabled: year === currentYear && i + 1 > currentMonth,
            }))}
            placeholder="选择月份"
            className="flex-1"
          />
        </div>

        {/* 信息区 */}
        <div className="space-y-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
          <p>
            目标月份：{year} 年 {month} 月
            {isFuture && (
              <span className="text-destructive">（未来月份，不可补签）</span>
            )}
          </p>
          <p>
            该月缺卡 {missing.length} 天
            {meta.maxDays != null && missing.length > meta.maxDays
              ? `，本次补最近 ${repairCount} 天`
              : `，本次补 ${repairCount} 天`}
          </p>
          {repairCount > 0 && (
            <p className="text-xs text-muted-foreground">
              补签日期：{willRepair[0]} ~ {willRepair[willRepair.length - 1]}
            </p>
          )}
          <p className="inline-flex items-center gap-1">
            所需积分：{meta.cost}
            <Coins className="h-3.5 w-3.5 text-amber-500" />
          </p>
          <p className="inline-flex items-center gap-1">
            当前积分：{points.points}
            <Coins className="h-3.5 w-3.5 text-amber-500" />
            {!affordable && <span className="text-destructive">（不足）</span>}
          </p>
        </div>

        {/* 省钱提示：分次补签的预期花费低于本档打包价时提示 */}
        {showSavingHint && (
          <div className="flex items-start gap-2 rounded-md border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {scope === 'week'
                ? `这 ${repairCount} 天如果逐个单独补签共需 ${estimate.cost} 积分（已计入连胜激冻 233 / 补签 648 的差异），比 7 天补签包便宜 ${saving} 积分。`
                : `如果改为 ${estimate.packs} 次 7 天补签${
                    estimate.singles > 0
                      ? ` + ${estimate.singles} 天单独补签`
                      : ''
                  }，预计只需 ${estimate.cost} 积分，比整月包便宜 ${saving} 积分。`}
            </span>
          </div>
        )}

        {/* 执行结果 */}
        {result && (
          <div
            className={
              'flex items-start gap-2 rounded-md border px-3 py-2 text-sm ' +
              (result.ok
                ? 'border-success/40 bg-success/10 text-success'
                : 'border-destructive/40 bg-destructive/10 text-destructive')
            }
          >
            {result.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>
              {result.ok
                ? `已批量补签 ${result.count} 天，消耗 ${result.cost} 积分。`
                : result.reason === 'insufficient'
                  ? `积分不足，至少需要 ${result.cost} 积分。`
                  : '该月没有可补签的日期。'}
            </span>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenChange(false)}
          >
            取消
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            disabled={!canConfirm}
            title={
              isFuture
                ? '不能选择未来月份'
                : repairCount === 0
                  ? '该月没有可补签的日期'
                  : !affordable
                    ? '积分不足'
                    : undefined
            }
          >
            确认补签 {repairCount} 天（-{meta.cost} 积分）
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
