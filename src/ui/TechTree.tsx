import { useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import {
  ArrowUpRight,
  BatteryCharging,
  Check,
  Hammer,
  Lock,
  Move,
  RotateCcw,
  Shield,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { branches, buildBlock, integrity, recipe, requires, serviceable } from '../game/construction'
import { guardPercent } from '../game/defense'
import { condition } from '../game/homestead'
import { describeBag, entries, items, physicalUnit, planIds, projects, type ItemId, type PlanId } from '../game/items'
import { has, inCrisis, isActive, maxGuard, powered, repairAmounts, workCost } from '../game/rules'
import { shopIds, type Game } from '../game/state'
import { duration } from '../game/time'
import { PREP_DAYS } from '../game/world'
import { Cost, type Actions } from './common'

function findShopSource(g: Game, id: ItemId) {
  return shopIds.find((k) => g.shops[k].offers.some((o) => o.id === id && o.count && o.wait + g.day < PREP_DAYS))
}

function branchOf(plan: PlanId) {
  return branches.findIndex((b) => b.levels.some((lvl) => (lvl as readonly PlanId[]).includes(plan)))
}

export function TechTree({ g, open, send, startPlan }: Actions & { startPlan?: PlanId }) {
  const can = (k: PlanId) => !buildBlock(g, k)
  const buildablePlans = planIds.filter(can)

  const initialBranch = startPlan ? Math.max(0, branchOf(startPlan)) : 0
  const [branchIdx, setBranchIdx] = useState(initialBranch)
  const [selected, setSelected] = useState<PlanId>(
    startPlan || (branches[initialBranch].levels[0][0] as PlanId)
  )
  const [showLocked, setShowLocked] = useState(true)

  // Pan & Zoom state for the interactive tree viewport
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const activeBranch = branches[branchIdx] || branches[0]
  const post = inCrisis(g)
  const missingHp = maxGuard(g) - g.guard
  const repairs = (Object.keys(repairAmounts) as ItemId[]).filter((id) => g.inventory[id])
  const repairTime = workCost(g, 'repair').time

  // Compute node positions inside the virtual SVG/HTML tree canvas (supports branching subtrees)
  const colWidth = 220
  const rowHeight = 104
  const padX = 28
  const padY = 30
  const maxRows = Math.max(1, ...activeBranch.levels.map((l) => l.length))
  const canvasW = Math.max(460, padX * 2 + activeBranch.levels.length * colWidth - 36)
  const canvasH = Math.max(210, padY * 2 + maxRows * rowHeight)

  const positions = new Map<PlanId, { x: number; y: number; tier: number }>()
  activeBranch.levels.forEach((level, col) => {
    const colH = level.length * rowHeight
    const offsetY = (canvasH - colH) / 2
    level.forEach((id, row) => {
      positions.set(id as PlanId, {
        x: padX + col * colWidth,
        y: offsetY + row * rowHeight + 12,
        tier: col + 1,
      })
    })
  })

  const edges: { from: { x: number; y: number }; to: { x: number; y: number }; active: boolean; done: boolean }[] = []
  positions.forEach((toPos, id) => {
    const req = requires[id]
    if (req && positions.has(req)) {
      const fromPos = positions.get(req)!
      edges.push({
        from: { x: fromPos.x + 168, y: fromPos.y + 36 },
        to: { x: toPos.x, y: toPos.y + 36 },
        active: has(g, req),
        done: has(g, req) && has(g, id),
      })
    }
  })

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y }
    setDragging(true)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    })
  }
  const onPointerUp = () => {
    dragRef.current = null
    setDragging(false)
  }
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    setZoom((z) => Number(Math.max(0.65, Math.min(1.55, z + (e.deltaY < 0 ? 0.1 : -0.1))).toFixed(2)))
  }

  const switchBranch = (idx: number) => {
    setBranchIdx(idx)
    setPan({ x: 0, y: 0 })
    setZoom(1)
    const b = branches[idx]
    const firstReady = b.levels.flat().find((id) => can(id as PlanId)) as PlanId | undefined
    setSelected(firstReady || (b.levels[0][0] as PlanId))
  }

  const renderPlanCard = (k: PlanId, compact = false) => {
    const plan = projects[k]
    const done = has(g, k)
    const ready = can(k)
    const { need, swaps } = recipe(g, k)
    const prior = requires[k]
    const locked = !!(prior && !has(g, prior))
    const n = integrity(g, k)
    const { time, energy, by, noise } = workCost(g, k)
    const enough = g.seconds >= time && g.hero.stamina >= energy

    return (
      <article
        key={k}
        data-project={k}
        className={
          'item-card project' +
          (ready ? ' ready' : '') +
          (done ? ' installed' : '') +
          (compact ? ' pinned-card' : '')
        }
      >
        <div className="item-title">
          <b>{plan.name}</b>
          {!!plan.guard && (
            <span className="def">
              <Shield size={15} />
              防御 +{plan.guard}
            </span>
          )}
          {plan.powered && (
            <span className={(done ? isActive(g, k) : powered(g)) ? 'good' : 'bad'}>
              <Zap size={14} />
              {done && n === 0 ? '需维修' : (done ? isActive(g, k) : powered(g)) ? '有电' : '需供电'}
            </span>
          )}
        </div>
        <p>{plan.desc}</p>
        {!done && prior && (
          <p className={locked ? 'gold' : 'good'}>
            前置 · {projects[prior].name}
            {locked ? '（未建）' : ' ✓'}
          </p>
        )}
        {done ? (
          <div className="installed-label">
            <Check size={16} />
            已建成 · 耐久 {n}%{' '}
            {n === 0 ? (
              <span className="bad">已停用</span>
            ) : (
              !isActive(g, k) && <span className="bad">尚未通电</span>
            )}
            {!!plan.guard && guardPercent(g, k) < 100 && <span>在上方修缮房屋可恢复防线耐久</span>}
            {serviceable(g, k) && n < 100 && (
              <button
                className="btn small"
                disabled={!g.inventory.parts || repairTime > g.seconds || g.hero.stamina < 5}
                onClick={() => send({ type: 'maintain', plan: k })}
              >
                保养 · 零件 ×1 <Cost time={repairTime} energy={5} />
              </button>
            )}
            {k === 'filter' && n < 30 && <span>在设施管理中更换滤芯</span>}
            {(k === 'bed' || k === 'curtains') && condition(g, k === 'bed' ? 'blanket' : 'cloth') < 100 && (
              <span>在设施管理的居家页缝补</span>
            )}
          </div>
        ) : (
          <>
            {swaps.map((s) => (
              <p key={s.from} className="swap">
                本局用 {describeBag(s.to)} 替代{items[s.from].name}
              </p>
            ))}
            <div className="recipe">
              {entries(need).map(([id, count]) => {
                const owned = g.inventory[id] || 0
                const missing = owned < count
                const store = missing && !post ? findShopSource(g, id) : null
                return (
                  <button
                    key={id}
                    className={missing ? 'short' : ''}
                    title={
                      missing && !g.pool.includes(id)
                        ? '本局未入池'
                        : store
                          ? '去采购'
                          : missing
                            ? '暂时无货'
                            : '材料足够'
                    }
                    disabled={!store}
                    onClick={() => {
                      if (store) open({ kind: 'shop', shop: store, query: items[id].name })
                    }}
                  >
                    {items[id].name}{' '}
                    {missing && !g.pool.includes(id) ? '未入池' : owned + '/' + count + physicalUnit(id)}
                    {store && <ArrowUpRight size={13} />}
                  </button>
                )
              })}
            </div>
            <div className="item-foot">
              <span className="hint">
                {by}
                {!!noise && ' · 噪声 +' + noise}
              </span>
              <Cost time={time} energy={energy} />
              <button
                className={'btn small' + (ready ? ' primary' : '')}
                disabled={!ready || !enough}
                onClick={() => send({ type: 'build', plan: k })}
                aria-label={'建造' + plan.name}
              >
                {locked
                  ? '前置未建'
                  : !ready
                    ? '缺材料'
                    : !enough
                      ? g.seconds < time
                        ? '时间不足'
                        : '体力不足'
                      : '立即建造'}
              </button>
            </div>
          </>
        )}
      </article>
    )
  }

  return (
    <div className="construction">
      {missingHp > 0 && (
        <div className="repair-strip">
          <div className="row">
            <Wrench size={16} />
            <b>修缮房屋</b>
            <span>缺损 {missingHp} 点</span>
            <Cost time={repairTime} energy={5} />
          </div>
          {repairs.length ? (
            <div className="row wrap">
              {repairs.map((id) => (
                <button
                  key={id}
                  className="btn small"
                  disabled={workCost(g, 'repair', id).time > g.seconds || g.hero.stamina < 5}
                  onClick={() => send({ type: 'repair', item: id })}
                >
                  {items[id].name} ×1 · {duration(workCost(g, 'repair', id).time)}{' '}
                  <b className="good">+{Math.min(repairAmounts[id]!, missingHp)}</b>
                </button>
              ))}
            </div>
          ) : (
            <p className="hint">需要木板、砖块、胶带或钢板。五金店可能有。</p>
          )}
        </div>
      )}

      {/* Pinned buildable strip: highlights all currently buildable projects across branches */}
      {buildablePlans.length > 0 && (
        <section className="build-pinned" aria-label="当前可建置顶">
          <div className="build-pinned-head">
            <Hammer size={16} />
            <b>当前可建（{buildablePlans.length}）</b>
            <span className={'power ' + (powered(g) ? 'good' : '')}>
              <BatteryCharging size={15} />
              {powered(g) ? '已供电' : '无备用电源'}
            </span>
          </div>
          <div className="build-pinned-row">
            {buildablePlans.map((id) => {
              const p = projects[id]
              const { time, energy } = workCost(g, id)
              const enough = g.seconds >= time && g.hero.stamina >= energy
              return (
                <div key={id} className="pinned-chip">
                  <button
                    type="button"
                    className="pinned-focus"
                    onClick={() => {
                      const bIdx = branchOf(id)
                      if (bIdx >= 0) setBranchIdx(bIdx)
                      setSelected(id)
                    }}
                  >
                    <b>{p.name}</b>
                    {!!p.guard && <small>防+{p.guard}</small>}
                  </button>
                  <button
                    type="button"
                    className="btn small primary"
                    disabled={!enough}
                    aria-label={(id === selected ? '快捷建造' : '建造') + p.name}
                    onClick={() => send({ type: 'build', plan: id })}
                  >
                    建造
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Main UI-07 Split: Left Branch Selector + Right Interactive Pannable/Zoomable Tree */}
      <div className="tech-tree-layout">
        <aside className="tech-branch-list" role="tablist" aria-label="工程分支">
          {branches.map((branch, idx) => {
            const ids = branch.levels.flat() as PlanId[]
            const doneCount = ids.filter((id) => has(g, id)).length
            const readyCount = ids.filter(can).length
            return (
              <button
                key={branch.name}
                type="button"
                role="tab"
                aria-selected={idx === branchIdx}
                className={'tech-branch-btn' + (idx === branchIdx ? ' active' : '') + (readyCount ? ' has-ready' : '')}
                onClick={() => switchBranch(idx)}
              >
                <span className="tech-branch-name">{branch.name}</span>
                <span className="tech-branch-meta">
                  {readyCount > 0 && <em className="ready-dot">可建 {readyCount}</em>}
                  <small>
                    {doneCount}/{ids.length}
                  </small>
                </span>
              </button>
            )
          })}
        </aside>

        <div className="tech-tree-stage">
          <div className="tech-tree-toolbar">
            <span className="tech-tree-title">
              <b>{activeBranch.name}分支</b>
              <small>
                <Move size={13} /> 拖动平移 · 滚轮缩放
              </small>
            </span>
            <div className="tech-tree-controls">
              <button
                type="button"
                className="btn small"
                onClick={() => setShowLocked((v) => !v)}
                aria-pressed={!showLocked}
              >
                {showLocked ? '折叠未解锁' : '展开未解锁'}
              </button>
              <button
                type="button"
                className="btn small icon-only"
                aria-label="缩小工程树"
                onClick={() => setZoom((z) => Number(Math.max(0.65, z - 0.15).toFixed(2)))}
              >
                <ZoomOut size={15} />
              </button>
              <span className="zoom-readout">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="btn small icon-only"
                aria-label="放大工程树"
                onClick={() => setZoom((z) => Number(Math.min(1.55, z + 0.15).toFixed(2)))}
              >
                <ZoomIn size={15} />
              </button>
              <button
                type="button"
                className="btn small icon-only"
                aria-label="重置视图"
                title="重置视图"
                onClick={() => {
                  setZoom(1)
                  setPan({ x: 0, y: 0 })
                }}
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          <div
            className={'tech-tree-viewport build-branch' + (dragging ? ' dragging' : '')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
            aria-label={activeBranch.name + '工程树'}
          >
            <div
              className="tech-tree-canvas"
              style={{
                width: canvasW,
                height: canvasH,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              <svg className="tech-tree-edges" width={canvasW} height={canvasH} aria-hidden="true">
                {edges.map((e, i) => {
                  const midX = Math.round((e.from.x + e.to.x) / 2)
                  const d = `M ${e.from.x} ${e.from.y} L ${midX} ${e.from.y} L ${midX} ${e.to.y} L ${e.to.x} ${e.to.y}`
                  return (
                    <g key={i}>
                      <path
                        d={d}
                        className={'tech-edge' + (e.done ? ' done' : e.active ? ' active' : '')}
                      />
                      <circle
                        cx={e.from.x}
                        cy={e.from.y}
                        r={3}
                        className={'tech-joint' + (e.done ? ' done' : e.active ? ' active' : '')}
                      />
                      <circle
                        cx={e.to.x}
                        cy={e.to.y}
                        r={3.2}
                        className={'tech-joint' + (e.done ? ' done' : e.active ? ' active' : '')}
                      />
                    </g>
                  )
                })}
              </svg>

              {Array.from(positions.entries()).map(([id, pos]) => {
                const done = has(g, id)
                const locked = !!(requires[id] && !has(g, requires[id]!))
                const ready = can(id)
                if (locked && !showLocked && selected !== id) return null
                const plan = projects[id]
                const n = integrity(g, id)
                return (
                  <button
                    key={id}
                    type="button"
                    data-node={id}
                    className={
                      'tech-node' +
                      (done ? ' done' : locked ? ' locked' : ready ? ' available' : ' pending') +
                      (selected === id ? ' selected' : '')
                    }
                    style={{ left: pos.x, top: pos.y }}
                    aria-pressed={selected === id}
                    onClick={() => setSelected(id)}
                  >
                    <span className="tech-node-top">
                      <span className="tech-tier-tag">STAGE 0{pos.tier}</span>
                      {done ? (
                        <span className="tech-state good">
                          <Check size={13} /> 已建 {n}%
                        </span>
                      ) : locked ? (
                        <span className="tech-state muted">
                          <Lock size={12} /> 待解锁
                        </span>
                      ) : ready ? (
                        <span className="tech-state gold">● 可建造</span>
                      ) : (
                        <span className="tech-state muted">缺材料</span>
                      )}
                    </span>
                    <strong className="tech-node-name">{plan.name}</strong>
                    <span className="tech-node-sub">
                      {plan.guard ? `防线加固 +${plan.guard}` : plan.powered ? '供电工程设施' : '生存基础工程'}
                    </span>
                    {done && (
                      <span className="tech-node-dur" aria-hidden="true">
                        <i style={{ width: `${Math.max(0, Math.min(100, n))}%` }} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      <p className="hint">
        {post ? '工坊可切换施工工具。' : '点击缺少的材料可跳到有货的商店。'} 监控、电台每晚各需 1 格。
      </p>

      {/* Selected Project Detail Card */}
      <div className="item-grid plan-grid single-plan">{renderPlanCard(selected)}</div>
    </div>
  )
}
