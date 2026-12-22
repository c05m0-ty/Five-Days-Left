import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Layers,
  Lock,
  Package,
} from 'lucide-react'
import { categories, items, physicalUnit, type ItemId } from '../game/items'
import { shelfLife } from '../game/homestead'
import type { WarehouseTierInfo } from '../game/uiHelpers'
import { ItemIcon } from './icons'

export interface GridCellData {
  key: string
  id: ItemId
  qty?: number
  qtyText?: string
  priceText?: string
  oldPriceText?: string
  badgeText?: string | null
  badgeTone?: 'danger' | 'warn' | 'good' | 'info' | null
  subBadgeText?: string | null
  subBadgeTone?: 'danger' | 'warn' | 'good' | 'info' | null
  disabled?: boolean
  disabledReason?: string
  selected?: boolean
  equipped?: boolean
  warningBanner?: string | null
  metaLines?: string[]
  usageHint?: string
  actionHint?: string
  ariaLabel?: string
  draggable?: boolean
  cellFooter?: ReactNode
}

interface TooltipState {
  cell: GridCellData
  rect: DOMRect
}

function ItemTooltip({ cell, rect }: TooltipState) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({
    left: rect.right + 10,
    top: rect.top,
    ready: false,
  })
  const item = items[cell.id]

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const tip = el.getBoundingClientRect()
    const pad = 12
    const vw = window.innerWidth
    const vh = window.innerHeight

    let left = rect.right + 10
    if (left + tip.width > vw - pad) {
      left = rect.left - tip.width - 10
    }
    if (left < pad) {
      left = Math.max(pad, Math.min(vw - tip.width - pad, rect.left + (rect.width - tip.width) / 2))
    }

    let top = rect.top
    if (left < rect.right && left + tip.width > rect.left) {
      // Horizontal overlap fallback: place above or below cell so we never cover target cell
      top = rect.bottom + 10
      if (top + tip.height > vh - pad) {
        top = Math.max(pad, rect.top - tip.height - 10)
      }
    } else {
      top = Math.max(pad, Math.min(vh - tip.height - pad, rect.top))
    }

    setPos({ left, top, ready: true })
  }, [rect, cell.key])

  const effects: string[] = []
  if (item.food) effects.push(`饱腹 +${item.food}`)
  if (item.water) effects.push(`解渴 +${item.water}`)
  if (item.hp) effects.push(`健康 +${item.hp}`)
  if (item.stamina) effects.push(`体力 +${item.stamina}`)
  if (item.mind) effects.push(`精神 +${item.mind}`)
  if (item.power) effects.push(`防身 ${item.power}`)
  if (item.armor) effects.push(`护甲 ${item.armor}`)
  if (item.slots) effects.push(`背包 +${item.slots} 格`)

  const life = shelfLife(cell.id)

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className={'tac-tooltip' + (pos.ready ? ' ready' : '')}
      data-category={item.cat}
      style={{ left: pos.left, top: pos.top }}
    >
      {cell.warningBanner && (
        <div className="tac-tip-warn">
          <AlertTriangle size={14} />
          <span>{cell.warningBanner}</span>
        </div>
      )}
      <div className="tac-tip-head">
        <ItemIcon id={cell.id} />
        <div>
          <strong>{item.name}</strong>
          <small>
            {categories[item.cat]} · {item.spec}
          </small>
        </div>
        {cell.qty !== undefined && <b className="tac-tip-qty">×{cell.qty}{physicalUnit(cell.id)}</b>}
      </div>

      <div className="tac-tip-group">
        {cell.priceText && (
          <div className="tac-tip-price">
            <span>价格</span>
            <b>
              {cell.priceText}
              {cell.oldPriceText && <s>{cell.oldPriceText}</s>}
            </b>
          </div>
        )}
        {effects.length > 0 && <div className="tac-tip-effects">{effects.join(' · ')}</div>}
        <p className="tac-tip-desc">{item.text}</p>
      </div>

      <div className="tac-tip-meta">
        <span>占格：1×1</span>
        {life ? <span>保质期：{life} 天</span> : null}
        {cell.metaLines?.map((line, idx) => (
          <span key={idx}>{line}</span>
        ))}
      </div>

      {(cell.usageHint || cell.actionHint || cell.disabledReason) && (
        <div className="tac-tip-foot">
          {cell.disabledReason ? (
            <span className="bad">{cell.disabledReason}</span>
          ) : (
            <>
              {cell.usageHint && <span>{cell.usageHint}</span>}
              {cell.actionHint && <em>{cell.actionHint}</em>}
            </>
          )}
        </div>
      )}
    </div>,
    document.body
  )
}

export function WarehouseTierBar({
  tier,
  usedSlots,
  totalLabel,
  extra,
}: {
  tier: WarehouseTierInfo
  usedSlots: number
  totalLabel?: string
  extra?: ReactNode
}) {
  return (
    <div className={'warehouse-tier ' + tier.theme}>
      <div className="tier-badge">
        <Layers size={16} />
        <strong>{tier.title}</strong>
      </div>
      <span className="tier-sub">{tier.subtitle}</span>
      <span className="tier-count">
        <Package size={14} />
        {totalLabel || `已存 ${usedSlots} 类物资`}
      </span>
      {extra && <div className="tier-extra">{extra}</div>}
    </div>
  )
}

export interface ItemGridProps {
  cells: GridCellData[]
  selectedKey?: string | null
  onSelect?: (cell: GridCellData) => void
  onDoubleClick?: (cell: GridCellData) => void
  pageSize?: number
  minSlots?: number
  lockedSlots?: number
  columns?: 'auto' | 'compact' | 'shop'
  emptyMessage?: string
  ariaLabel?: string
  draggable?: boolean
  onDragStartCell?: (cell: GridCellData, e: DragEvent<HTMLButtonElement>) => void
  onDropCell?: (targetIndex: number, e: DragEvent<HTMLElement>) => void
  onDropContainer?: (e: DragEvent<HTMLDivElement>) => void
  className?: string
}

export function ItemGrid({
  cells,
  selectedKey,
  onSelect,
  onDoubleClick,
  pageSize = 18,
  minSlots = 12,
  lockedSlots = 0,
  columns = 'auto',
  emptyMessage = '暂无物品',
  ariaLabel = '物资网格',
  draggable = false,
  onDragStartCell,
  onDropCell,
  onDropContainer,
  className = '',
}: ItemGridProps) {
  const [page, setPage] = useState(1)
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const timerRef = useRef<number | null>(null)

  const totalPages = Math.max(1, Math.ceil(cells.length / pageSize))
  const safePage = Math.min(page, totalPages)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const hideTooltip = () => {
    clearTimer()
    setTooltip(null)
  }

  useEffect(() => {
    setPage((p) => Math.min(p, totalPages))
    hideTooltip()
  }, [totalPages, cells.length])

  useEffect(() => {
    const onScroll = () => hideTooltip()
    window.addEventListener('scroll', onScroll, true)
    return () => {
      clearTimer()
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [])

  const start = (safePage - 1) * pageSize
  const slice = cells.slice(start, start + pageSize)
  const targetSlotCount = Math.max(slice.length, Math.min(pageSize, minSlots))
  const emptyCount = Math.max(0, targetSlotCount - slice.length - lockedSlots)

  const scheduleTooltip = (cell: GridCellData, el: HTMLElement, instant = false) => {
    clearTimer()
    const openTip = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setTooltip({ cell, rect })
    }
    if (instant) {
      openTip()
    } else {
      timerRef.current = window.setTimeout(openTip, 180)
    }
  }

  return (
    <div
      className={'tac-grid-wrap ' + columns + (dragOver ? ' drag-over ' : ' ') + className}
      onDragOver={(e) => {
        if (!onDropContainer && !onDropCell) return
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false)
        if (onDropContainer) {
          e.preventDefault()
          onDropContainer(e)
        }
      }}
    >
      {cells.length === 0 && minSlots === 0 ? (
        <div className="tac-grid-empty">{emptyMessage}</div>
      ) : (
        <div className="tac-grid" role="list" aria-label={ariaLabel}>
          {slice.map((cell, idx) => {
            const item = items[cell.id]
            const isSelected = cell.selected || selectedKey === cell.key
            const canDrag = draggable || cell.draggable
            return (
              <div
                key={cell.key}
                role="listitem"
                className={
                  'tac-cell-shell' +
                  (isSelected ? ' selected' : '') +
                  (cell.disabled ? ' disabled' : '') +
                  (cell.equipped ? ' equipped' : '')
                }
                data-category={item.cat}
                data-item={cell.id}
                onDragOver={(e) => {
                  if (!onDropCell) return
                  e.preventDefault()
                }}
                onDrop={(e) => {
                  if (!onDropCell) return
                  e.preventDefault()
                  e.stopPropagation()
                  setDragOver(false)
                  onDropCell(start + idx, e)
                }}
              >
                <button
                  type="button"
                  className="tac-cell"
                  aria-pressed={isSelected}
                  aria-label={cell.ariaLabel || item.name}
                  draggable={canDrag}
                  onClick={() => onSelect?.(cell)}
                  onDoubleClick={() => onDoubleClick?.(cell)}
                  onPointerEnter={(e) => scheduleTooltip(cell, e.currentTarget, false)}
                  onPointerLeave={hideTooltip}
                  onFocus={(e) => scheduleTooltip(cell, e.currentTarget, true)}
                  onBlur={hideTooltip}
                  onDragStart={(e) => {
                    hideTooltip()
                    onDragStartCell?.(cell, e)
                  }}
                >
                  <span className="tac-cell-top">
                    {cell.badgeText && (
                      <span className={'tac-badge ' + (cell.badgeTone || 'info')}>{cell.badgeText}</span>
                    )}
                    {cell.subBadgeText && (
                      <span className={'tac-badge sub ' + (cell.subBadgeTone || 'info')}>{cell.subBadgeText}</span>
                    )}
                  </span>
                  <span className="tac-cell-icon">
                    <ItemIcon id={cell.id} />
                  </span>
                  <span className="tac-cell-name">{item.name}</span>
                  <span className="tac-cell-bottom">
                    {cell.priceText ? (
                      <b className="tac-price">{cell.priceText}</b>
                    ) : (
                      <span className="tac-cat-label">{categories[item.cat]}</span>
                    )}
                    {(cell.qtyText || cell.qty !== undefined) && (
                      <em className="tac-qty">{cell.qtyText ?? `×${cell.qty}`}</em>
                    )}
                  </span>
                </button>
                {cell.cellFooter && <div className="tac-cell-foot">{cell.cellFooter}</div>}
              </div>
            )
          })}

          {Array.from({ length: emptyCount }).map((_, i) => (
            <div
              key={'empty-' + i}
              className="tac-cell-empty"
              aria-hidden="true"
              onDragOver={(e) => {
                if (!onDropCell) return
                e.preventDefault()
              }}
              onDrop={(e) => {
                if (!onDropCell) return
                e.preventDefault()
                e.stopPropagation()
                setDragOver(false)
                onDropCell(start + slice.length + i, e)
              }}
            >
              <span className="tac-slot-cross" />
            </div>
          ))}

          {Array.from({ length: lockedSlots }).map((_, i) => (
            <div key={'locked-' + i} className="tac-cell-locked" aria-label="未解锁槽位" title="当前背包容量未解锁">
              <Lock size={14} />
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="tac-pager" role="navigation" aria-label="网格分页">
          <button
            type="button"
            className="btn small"
            disabled={safePage <= 1}
            onClick={() => {
              hideTooltip()
              setPage((p) => Math.max(1, p - 1))
            }}
          >
            <ChevronLeft size={15} />
            上一页
          </button>
          <span className="tac-page-num">
            第 <b>{safePage}</b> / {totalPages} 页
          </span>
          <button
            type="button"
            className="btn small"
            disabled={safePage >= totalPages}
            onClick={() => {
              hideTooltip()
              setPage((p) => Math.min(totalPages, p + 1))
            }}
          >
            下一页
            <ChevronRight size={15} />
          </button>
        </div>
      )}

      {tooltip && <ItemTooltip cell={tooltip.cell} rect={tooltip.rect} />}
    </div>
  )
}
