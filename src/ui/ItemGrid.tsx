import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Lock,
  Package,
  ShieldCheck,
} from 'lucide-react'
import { categories, items, physicalUnit, type Category, type ItemId } from '../game/items'
import { shelfLife } from '../game/homestead'
import {
  getItemFootprint,
  packGridPages,
  type Footprint,
  type WarehouseTierInfo,
} from '../game/uiHelpers'
import { ItemSprite } from './icons'

export const CATEGORY_TINT: Record<Category, string> = {
  food: '#d99b4e',
  water: '#53b4d8',
  med: '#e26b63',
  arms: '#d97348',
  armor: '#6f9ec4',
  pack: '#7fb385',
  material: '#a3977e',
  tool: '#63b9af',
  life: '#b28fd0',
}

export interface GridCellData {
  key: string
  id: ItemId
  footprint?: Footprint
  qty?: number
  qtyText?: string
  priceText?: string
  oldPriceText?: string
  durability?: number | null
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

export function getEffectChips(id: ItemId): { label: string; tone: 'good' | 'gold' | 'info' | 'warn' }[] {
  const item = items[id]
  const chips: { label: string; tone: 'good' | 'gold' | 'info' | 'warn' }[] = []
  if (item.food) chips.push({ label: `饱腹 +${item.food}`, tone: 'gold' })
  if (item.water) chips.push({ label: `饮水 +${item.water}`, tone: 'info' })
  if (item.hp) chips.push({ label: `健康 +${item.hp}`, tone: 'good' })
  if (item.stamina) chips.push({ label: `体力 +${item.stamina}`, tone: 'gold' })
  if (item.mind) chips.push({ label: `精神 +${item.mind}`, tone: 'info' })
  if (item.power) chips.push({ label: `防身 ${item.power}`, tone: 'warn' })
  if (item.armor) chips.push({ label: `护甲 ${item.armor}`, tone: 'info' })
  if (item.slots) chips.push({ label: `容量 ${item.slots}格`, tone: 'good' })
  if (item.noise) chips.push({ label: `噪声 +${item.noise}`, tone: 'warn' })
  return chips
}

export function FootprintDiagram({ footprint }: { footprint: Footprint }) {
  const [w, h] = footprint
  const cols = Math.max(2, w)
  const rows = Math.max(2, h)
  return (
    <span className="tac-footprint" aria-label={`占格 ${w}×${h}`}>
      <span
        className="tac-fp-matrix"
        style={{
          gridTemplateColumns: `repeat(${cols}, 8px)`,
          gridTemplateRows: `repeat(${rows}, 8px)`,
        }}
      >
        {Array.from({ length: cols * rows }).map((_, idx) => {
          const cx = idx % cols
          const cy = Math.floor(idx / cols)
          const lit = cx < w && cy < h
          return <i key={idx} className={lit ? 'lit' : ''} />
        })}
      </span>
      <em>
        {w}×{h} 格
      </em>
    </span>
  )
}

interface TooltipState {
  cell: GridCellData
  rect: DOMRect
}

function ItemTooltip({ cell, rect }: TooltipState) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({
    left: rect.right + 12,
    top: rect.top,
    ready: false,
  })
  const item = items[cell.id]
  const fp = cell.footprint || getItemFootprint(cell.id)
  const tint = CATEGORY_TINT[item.cat]

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const tip = el.getBoundingClientRect()
    const pad = 12
    const vw = window.innerWidth
    const vh = window.innerHeight

    let left = rect.right + 12
    if (left + tip.width > vw - pad) {
      left = rect.left - tip.width - 12
    }
    if (left < pad) {
      left = Math.max(pad, Math.min(vw - tip.width - pad, rect.left + (rect.width - tip.width) / 2))
    }

    let top = rect.top
    if (left < rect.right && left + tip.width > rect.left) {
      top = rect.bottom + 10
      if (top + tip.height > vh - pad) {
        top = Math.max(pad, rect.top - tip.height - 10)
      }
    } else {
      top = Math.max(pad, Math.min(vh - tip.height - pad, rect.top))
    }

    setPos({ left, top, ready: true })
  }, [rect, cell.key])

  const chips = getEffectChips(cell.id)
  const life = shelfLife(cell.id)
  const dur = cell.durability

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className={'tac-tooltip' + (pos.ready ? ' ready' : '')}
      data-category={item.cat}
      style={{ left: pos.left, top: pos.top, '--tint': tint } as CSSProperties}
    >
      {cell.warningBanner && (
        <div className="tac-tip-warn">
          <AlertTriangle size={14} />
          <span>{cell.warningBanner}</span>
        </div>
      )}
      <div className="tac-tip-head">
        <div className="tac-tip-art">
          <ItemSprite id={cell.id} size={36} />
        </div>
        <div className="tac-tip-title">
          <strong>{item.name}</strong>
          <small>
            <span className="tac-cat-pill">{categories[item.cat]}</span>
            <span>{item.spec}</span>
          </small>
        </div>
        {cell.qty !== undefined && (
          <b className="tac-tip-qty">
            ×{cell.qty}
            {physicalUnit(cell.id)}
          </b>
        )}
      </div>

      <div className="tac-tip-group">
        {cell.priceText && (
          <div className="tac-tip-price">
            <span>单价</span>
            <b>
              {cell.priceText}
              {cell.oldPriceText && <s>{cell.oldPriceText}</s>}
            </b>
          </div>
        )}
        {chips.length > 0 && (
          <div className="tac-tip-chips">
            {chips.map((c, i) => (
              <span key={i} className={'tac-stat-chip ' + c.tone}>
                {c.label}
              </span>
            ))}
          </div>
        )}
        <p className="tac-tip-desc">{item.text}</p>
      </div>

      {dur !== null && dur !== undefined && (
        <div className="tac-tip-dur">
          <span>结构耐久</span>
          <div className="tac-dur-track">
            <i
              style={{
                width: `${Math.max(0, Math.min(100, dur))}%`,
                background: dur < 40 ? '#e06456' : dur < 75 ? '#e4b34c' : '#6fc48d',
              }}
            />
          </div>
          <b>{dur}%</b>
        </div>
      )}

      <div className="tac-tip-meta">
        <FootprintDiagram footprint={fp} />
        <div className="tac-tip-meta-lines">
          {life ? <span>常温保质：{life} 天</span> : null}
          {cell.metaLines?.map((line, idx) => (
            <span key={idx}>{line}</span>
          ))}
        </div>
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

function TierSchematicSvg({ level }: { level: 1 | 2 | 3 }) {
  if (level === 3) {
    return (
      <svg viewBox="0 0 68 54" className="tier-svg" aria-hidden="true">
        <rect x="2" y="2" width="64" height="50" rx="4" fill="#171510" stroke="#c79b44" strokeWidth="1.3" />
        <path d="M8 42 L34 50 L60 42 L60 15 L34 6 L8 15 Z" fill="#272216" stroke="#e4b85c" strokeWidth="1.2" />
        <path d="M34 6 L34 50 M8 15 L34 24 L60 15 M8 28 L34 37 L60 28" stroke="#c79b44" strokeWidth="0.9" opacity="0.8" />
        <rect x="16" y="22" width="11" height="14" fill="#3e331c" stroke="#ffd479" strokeWidth="1" />
        <rect x="41" y="22" width="11" height="14" fill="#3e331c" stroke="#ffd479" strokeWidth="1" />
        <circle cx="58" cy="10" r="2.5" fill="#7be0a0" />
      </svg>
    )
  }
  if (level === 2) {
    return (
      <svg viewBox="0 0 68 54" className="tier-svg" aria-hidden="true">
        <rect x="2" y="2" width="64" height="50" rx="4" fill="#101b1e" stroke="#4f8e89" strokeWidth="1.3" />
        <path d="M10 42 L34 49 L58 42 L58 14 L34 7 L10 14 Z" fill="#172a2e" stroke="#76c7bf" strokeWidth="1.2" />
        <path d="M34 7 L34 49 M10 23 L34 30 L58 23 M10 33 L34 40 L58 33" stroke="#5aa9a2" strokeWidth="0.9" />
        <line x1="10" y1="14" x2="34" y2="30" stroke="#5aa9a2" strokeWidth="0.7" strokeDasharray="2 2" />
        <line x1="58" y1="14" x2="34" y2="30" stroke="#5aa9a2" strokeWidth="0.7" strokeDasharray="2 2" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 68 54" className="tier-svg" aria-hidden="true">
      <rect x="2" y="2" width="64" height="50" rx="4" fill="#181c1e" stroke="#566365" strokeWidth="1.2" />
      <path d="M14 43 L14 13 L54 13 L54 43" fill="none" stroke="#9aa8a6" strokeWidth="1.4" />
      <line x1="14" y1="23" x2="54" y2="23" stroke="#859492" strokeWidth="1.3" />
      <line x1="14" y1="34" x2="54" y2="34" stroke="#859492" strokeWidth="1.3" />
      <rect x="19" y="16" width="10" height="6" fill="#354042" stroke="#9db0ad" strokeWidth="0.9" />
      <rect x="36" y="26" width="13" height="7" fill="#3a3529" stroke="#bfa163" strokeWidth="0.9" />
    </svg>
  )
}

export function WarehouseTierBar({
  tier,
  usedSlots,
  occupiedUnits,
  totalLabel,
  extra,
}: {
  tier: WarehouseTierInfo
  usedSlots: number
  occupiedUnits?: number
  totalLabel?: string
  extra?: ReactNode
}) {
  const pageCap = tier.cols * tier.rows
  const units = occupiedUnits ?? usedSlots
  const pct = Math.min(100, Math.round((units / Math.max(1, pageCap)) * 100))

  return (
    <div className={'warehouse-tier ' + tier.theme}>
      <TierSchematicSvg level={tier.level} />
      <div className="tier-main">
        <div className="tier-head-row">
          <span className="tier-code">{tier.code}</span>
          <strong className="tier-title">{tier.title}</strong>
          <span className="tier-sub">{tier.subtitle}</span>
        </div>
        <div className="tier-meter-row">
          <div className="tier-meter-track" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </div>
          <span className="tier-upgrade-hint">
            <ShieldCheck size={13} />
            {tier.upgradeHint}
          </span>
        </div>
      </div>
      <div className="tier-telemetry">
        <span className="tier-count">
          <Package size={14} />
          {totalLabel || `已存 ${usedSlots} 类`}
        </span>
        <small className="tier-grid-cap">
          单页矩阵 {tier.cols}×{tier.rows}（已占 {units} 格）
        </small>
        {extra && <div className="tier-extra">{extra}</div>}
      </div>
    </div>
  )
}

export function TacticalInspector({
  id,
  qtyText,
  subtitle,
  description,
  warning,
  durability,
  metaLines,
  actions,
}: {
  id: ItemId
  qtyText?: string
  subtitle?: string
  description?: string
  warning?: string | null
  durability?: number | null
  metaLines?: string[]
  actions?: ReactNode
}) {
  const item = items[id]
  const fp = getItemFootprint(id)
  const chips = getEffectChips(id)
  const tint = CATEGORY_TINT[item.cat]

  return (
    <aside
      className="tac-inspector tac-detail-bar"
      aria-label="选中物资检视面板"
      style={{ '--tint': tint } as CSSProperties}
    >
      <div className="tac-insp-kicker">
        <span>
          <Crosshair size={13} /> SELECTED // 物资检视
        </span>
        <em>{categories[item.cat]}</em>
      </div>

      <div className="tac-insp-stage">
        <span className="tac-reticle-ring" aria-hidden="true" />
        <span className="tac-stage-corners" aria-hidden="true" />
        <ItemSprite id={id} size={76} />
        {qtyText && <b className="tac-insp-qty">{qtyText}</b>}
      </div>

      <div className="tac-insp-head tac-detail-info">
        <div>
          <b>{item.name}</b>
          <small>{subtitle || item.spec}</small>
        </div>
        <FootprintDiagram footprint={fp} />
      </div>

      {warning && (
        <div className="tac-insp-warn">
          <AlertTriangle size={13} />
          <span>{warning}</span>
        </div>
      )}

      {chips.length > 0 && (
        <div className="tac-tip-chips">
          {chips.map((c, i) => (
            <span key={i} className={'tac-stat-chip ' + c.tone}>
              {c.label}
            </span>
          ))}
        </div>
      )}

      {durability !== null && durability !== undefined && (
        <div className="tac-tip-dur insp">
          <span>当前耐久</span>
          <div className="tac-dur-track">
            <i
              style={{
                width: `${Math.max(0, Math.min(100, durability))}%`,
                background: durability < 40 ? '#e06456' : durability < 75 ? '#e4b34c' : '#6fc48d',
              }}
            />
          </div>
          <b>{durability}%</b>
        </div>
      )}

      {metaLines && metaLines.length > 0 && (
        <div className="tac-insp-meta">
          {metaLines.map((m, idx) => (
            <span key={idx}>{m}</span>
          ))}
        </div>
      )}

      <p className="tac-insp-desc">{description || item.text}</p>

      {actions && <div className="tac-insp-actions tac-detail-actions">{actions}</div>}
    </aside>
  )
}

export interface ItemGridProps {
  cells: GridCellData[]
  selectedKey?: string | null
  onSelect?: (cell: GridCellData) => void
  onDoubleClick?: (cell: GridCellData) => void
  matrixCols?: number
  matrixRows?: number
  boardTag?: string
  showRulers?: boolean
  uniformFootprint?: Footprint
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

const COL_LETTERS = 'ABCDEFGHIJKLMNOP'

export function ItemGrid({
  cells,
  selectedKey,
  onSelect,
  onDoubleClick,
  matrixCols,
  matrixRows,
  boardTag,
  showRulers = true,
  uniformFootprint,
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
  const wrapRef = useRef<HTMLDivElement>(null)
  const [containerW, setContainerW] = useState<number>(820)
  const [page, setPage] = useState(1)
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const timerRef = useRef<number | null>(null)
  const tooltipOpenRef = useRef(false)

  tooltipOpenRef.current = tooltip !== null

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth
      if (w > 0) setContainerW(w)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const defaultCols = matrixCols ?? (columns === 'compact' ? 5 : columns === 'shop' ? 8 : 9)
  const defaultRows = matrixRows ?? (columns === 'compact' ? 4 : columns === 'shop' ? 4 : 4)

  const effectiveCols = useMemo(() => {
    if (containerW < 310) return Math.min(defaultCols, 4)
    if (containerW < 410) return Math.min(defaultCols, 5)
    if (containerW < 500) return Math.min(defaultCols, 6)
    if (containerW < 580) return Math.min(defaultCols, 7)
    if (containerW < 650) return Math.min(defaultCols, 8)
    return defaultCols
  }, [containerW, defaultCols])

  const effectiveRulers = showRulers && containerW >= 360

  const normalizedCells = useMemo(
    () =>
      cells.map((c) => ({
        ...c,
        footprint: uniformFootprint || c.footprint || getItemFootprint(c.id),
      })),
    [cells, uniformFootprint]
  )

  const { pages, totalUsedSlots } = useMemo(
    () => packGridPages(normalizedCells, effectiveCols, defaultRows, lockedSlots),
    [normalizedCells, effectiveCols, defaultRows, lockedSlots]
  )

  const totalPages = Math.max(1, pages.length)
  const safePage = Math.min(page, totalPages)
  const activePage = pages[safePage - 1] || pages[0]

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

  const scheduleTooltip = (cell: GridCellData, el: HTMLElement, instant = false) => {
    clearTimer()
    const openTip = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setTooltip({ cell, rect })
    }
    if (instant) {
      openTip()
    } else {
      // Smooth quick handoff (40ms) when sweeping across adjacent items; 160ms on cold entry
      const delay = tooltipOpenRef.current ? 40 : 160
      timerRef.current = window.setTimeout(openTip, delay)
    }
  }

  return (
    <div
      ref={wrapRef}
      className={
        'tac-grid-wrap ' +
        columns +
        (effectiveRulers ? ' with-rulers' : '') +
        (dragOver ? ' drag-over ' : ' ') +
        className
      }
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
        <div className="tac-board-frame">
          {boardTag && (
            <div className="tac-board-plate" aria-hidden="true">
              <span className="tac-plate-dot" />
              <b>{boardTag}</b>
              <em>
                MATRIX {effectiveCols}×{defaultRows}
              </em>
            </div>
          )}
          {effectiveRulers && (
            <div
              className="tac-col-ruler"
              aria-hidden="true"
              style={{
                gridTemplateColumns: `22px repeat(${effectiveCols}, minmax(0, 1fr))`,
              }}
            >
              <span className="tac-ruler-origin">⌖</span>
              {Array.from({ length: effectiveCols }).map((_, cIdx) => (
                <span key={cIdx}>{COL_LETTERS[cIdx] || cIdx + 1}</span>
              ))}
            </div>
          )}

          <div className="tac-board-body">
            {effectiveRulers && (
              <div
                className="tac-row-ruler"
                aria-hidden="true"
                style={{
                  gridTemplateRows: `repeat(${defaultRows}, var(--tac-unit, 68px))`,
                }}
              >
                {Array.from({ length: defaultRows }).map((_, rIdx) => (
                  <span key={rIdx}>{String(rIdx + 1).padStart(2, '0')}</span>
                ))}
              </div>
            )}

            <div
              className="tac-grid tac-matrix"
              role="list"
              aria-label={ariaLabel}
              style={{
                gridTemplateColumns: `repeat(${effectiveCols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${defaultRows}, var(--tac-unit, 68px))`,
              }}
            >
              {activePage.placements.map((placed) => {
                const cell = placed.item
                const item = items[cell.id]
                const isSelected = cell.selected || selectedKey === cell.key
                const canDrag = draggable || cell.draggable
                const tint = CATEGORY_TINT[item.cat]
                const dur = cell.durability
                return (
                  <div
                    key={cell.key}
                    role="listitem"
                    className={
                      'tac-cell-shell' +
                      (isSelected ? ' selected' : '') +
                      (cell.disabled ? ' disabled' : '') +
                      (cell.equipped ? ' equipped' : '') +
                      (placed.w > 1 || placed.h > 1 ? ' multi-slot' : '') +
                      (cell.cellFooter ? ' has-footer' : '')
                    }
                    data-category={item.cat}
                    data-item={cell.id}
                    data-footprint={`${placed.w}x${placed.h}`}
                    style={
                      {
                        gridColumn: `${placed.x + 1} / span ${placed.w}`,
                        gridRow: `${placed.y + 1} / span ${placed.h}`,
                        '--tint': tint,
                        '--span-w': placed.w,
                        '--span-h': placed.h,
                      } as CSSProperties
                    }
                    onDragOver={(e) => {
                      if (!onDropCell) return
                      e.preventDefault()
                    }}
                    onDrop={(e) => {
                      if (!onDropCell) return
                      e.preventDefault()
                      e.stopPropagation()
                      setDragOver(false)
                      onDropCell(placed.index, e)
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
                      <span className="tac-corners" aria-hidden="true" />
                      {(cell.badgeText || cell.subBadgeText) && (
                        <span className="tac-cell-top">
                          {cell.badgeText ? (
                            <span className={'tac-badge ' + (cell.badgeTone || 'info')}>
                              {cell.badgeText}
                            </span>
                          ) : (
                            <span />
                          )}
                          {cell.subBadgeText && (
                            <span className={'tac-badge sub ' + (cell.subBadgeTone || 'info')}>
                              {cell.subBadgeText}
                            </span>
                          )}
                        </span>
                      )}

                      <span className="tac-cell-art">
                        <ItemSprite
                          id={cell.id}
                          size={placed.w >= 2 && placed.h >= 2 ? 68 : placed.w >= 2 || placed.h >= 2 ? 48 : 38}
                        />
                      </span>

                      <span className="tac-cell-bottom">
                        {cell.priceText ? (
                          <b className="tac-price">{cell.priceText}</b>
                        ) : (
                          <span className="tac-coord-tag" aria-hidden="true">
                            {COL_LETTERS[placed.x] || placed.x + 1}
                            {placed.y + 1}
                          </span>
                        )}
                        {(cell.qtyText || cell.qty !== undefined) && (
                          <em className="tac-qty">{cell.qtyText ?? `×${cell.qty}`}</em>
                        )}
                      </span>

                      {dur !== null && dur !== undefined && (
                        <span className="tac-cell-durbar" aria-hidden="true">
                          <i
                            style={{
                              width: `${Math.max(0, Math.min(100, dur))}%`,
                              background: dur < 40 ? '#e06456' : dur < 75 ? '#e4b34c' : '#6fc48d',
                            }}
                          />
                        </span>
                      )}
                    </button>
                    {cell.cellFooter && <div className="tac-cell-foot">{cell.cellFooter}</div>}
                  </div>
                )
              })}

              {activePage.emptyCoords.map((coord, i) => (
                <div
                  key={`empty-${coord.x}-${coord.y}`}
                  className="tac-cell-empty"
                  aria-hidden="true"
                  style={{
                    gridColumn: `${coord.x + 1} / span 1`,
                    gridRow: `${coord.y + 1} / span 1`,
                  }}
                  onDragOver={(e) => {
                    if (!onDropCell) return
                    e.preventDefault()
                  }}
                  onDrop={(e) => {
                    if (!onDropCell) return
                    e.preventDefault()
                    e.stopPropagation()
                    setDragOver(false)
                    onDropCell(activePage.placements.length + i, e)
                  }}
                >
                  <span className="tac-slot-cross" />
                </div>
              ))}

              {activePage.lockedCoords.map((coord) => (
                <div
                  key={`locked-${coord.x}-${coord.y}`}
                  className="tac-cell-locked"
                  aria-label="未解锁槽位"
                  title="当前背包容量未解锁"
                  style={{
                    gridColumn: `${coord.x + 1} / span 1`,
                    gridRow: `${coord.y + 1} / span 1`,
                  }}
                >
                  <Lock size={13} />
                </div>
              ))}
            </div>
          </div>

          {cells.length === 0 && (
            <div className="tac-matrix-empty-overlay">{emptyMessage}</div>
          )}
        </div>
      )}

      <div className="tac-grid-statusbar">
        <span className="tac-slot-readout">
          矩阵占用 <b>{activePage.usedSlots}</b> / {activePage.capacitySlots} 格
          {totalPages > 1 ? `（共 ${totalUsedSlots} 格 · ${cells.length} 项）` : ` · 共 ${cells.length} 项`}
        </span>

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
      </div>

      {tooltip && <ItemTooltip cell={tooltip.cell} rect={tooltip.rect} />}
    </div>
  )
}
