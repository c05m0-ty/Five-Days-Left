import { useMemo, useState } from 'react'
import {
  ArrowDownWideNarrow,
  BedDouble,
  Droplets,
  Hammer,
  House,
  PackageSearch,
  Search,
  ShoppingCart,
  Timer,
  Warehouse,
  Wrench,
} from 'lucide-react'
import { devices, isDevice, type DeviceId } from '../game/devices'
import { onSite, shelfLife } from '../game/homestead'
import {
  categories,
  entries,
  items,
  physicalUnit,
  planIds,
  projects,
  type Category,
  type ItemId,
  type PlanId,
} from '../game/items'
import { bestBefore } from '../game/nutrition'
import { groupKey, type SectionKey } from '../game/operations'
import { inCrisis, itemHealth, maxGuard, restGain, restLimit, supply, timeText } from '../game/rules'
import { getItemFootprint, itemStatusMeta, restActualGain, warehouseTier } from '../game/uiHelpers'
import { Cost, Modal, Tabs, type Actions } from './common'
import { InfectionControl } from './FieldHud'
import { ItemGrid, TacticalInspector, WarehouseTierBar, type GridCellData } from './ItemGrid'
import { TechTree } from './TechTree'
import { Workshop } from './Workshop'
import { PixelIcon } from './icons'

type BaseTab = 'inventory' | 'build' | 'rest' | 'workshop'
type StatusFilter = 'all' | 'expiring' | 'opened' | 'lowDur'
type SortMode = 'category' | 'size' | 'expiry'

function Rest({ g, send, open }: Actions) {
  const gain = restGain(g)
  const post = inCrisis(g)
  const restTime = post ? 50 : 65
  const actual = restActualGain(g, gain)
  const actualHp = gain.hp ? Math.max(0, Math.min(100, g.hero.hp + gain.hp) - g.hero.hp) : 0
  const hpFull = g.hero.hp >= 100

  return (
    <div className="rest-actions">
      <article>
        <Search />
        <div>
          <h3>翻找家中物品</h3>
          <p>
            每天可翻找一次，找到 {post ? '1' : '2'} 件物资。家中还剩 {6 - g.home.supplyRuns} 处。
          </p>
          <Cost time={35} energy={8} />
        </div>
        <button
          className="btn"
          disabled={g.home.supplyRuns >= 6 || g.searched || g.seconds < 35 || g.hero.stamina < 8}
          onClick={() => send({ type: 'search' })}
        >
          {g.home.supplyRuns >= 6 ? '已找遍全屋' : g.searched ? '今日已翻找' : '开始翻找'}
        </button>
      </article>
      <article>
        <BedDouble />
        <div>
          <h3>小睡片刻</h3>
          <div className="rest-gains" aria-label="本次休息实际收益">
            <span className={'rest-pill' + (actual.stamina.full ? ' full' : '')}>
              {actual.stamina.full ? (
                <>
                  体力已满 <small>（溢出不计，本次 +0）</small>
                </>
              ) : (
                <>
                  体力本次实际 +{actual.stamina.actual}
                  <small>
                    （上限 {actual.stamina.max}
                    {actual.stamina.actual < actual.stamina.nominal ? `，名义 +${actual.stamina.nominal}` : ''}）
                  </small>
                </>
              )}
            </span>
            <span className={'rest-pill' + (actual.mind.full ? ' full' : '')}>
              {actual.mind.full ? (
                <>
                  精神已满 <small>（溢出不计，本次 +0）</small>
                </>
              ) : (
                <>
                  精神本次实际 +{actual.mind.actual}
                  <small>
                    （上限 {actual.mind.max}
                    {actual.mind.actual < actual.mind.nominal ? `，名义 +${actual.mind.nominal}` : ''}）
                  </small>
                </>
              )}
            </span>
            {!!gain.hp && (
              <span className={'rest-pill' + (hpFull ? ' full' : '')}>
                {hpFull ? (
                  <>
                    健康已满 <small>（溢出不计，本次 +0）</small>
                  </>
                ) : (
                  <>
                    健康本次实际 +{actualHp}
                    <small>（上限 100）</small>
                  </>
                )}
              </span>
            )}
          </div>
          <p className="hint">今天还可休息 {restLimit - g.rests} 次。</p>
          <Cost time={restTime} />
        </div>
        <button
          className="btn"
          disabled={g.rests >= restLimit || g.seconds < restTime}
          onClick={() => send({ type: 'rest' })}
        >
          {g.rests >= restLimit ? '今天已休息' : '休息'}
        </button>
      </article>
      {!post && (
        <article>
          <Droplets />
          <div>
            <h3>用折叠桶蓄水</h3>
            <p>在停水前每天储备 3 份饮水，不消耗水桶。</p>
            <Cost time={25} energy={4} />
          </div>
          <button
            className="btn"
            disabled={!g.inventory.bucket || g.filled || g.seconds < 25 || g.hero.stamina < 4}
            onClick={() => send({ type: 'fill' })}
          >
            {!g.inventory.bucket ? '缺折叠水桶' : g.filled ? '今日已蓄水' : '蓄水'}
          </button>
        </article>
      )}
      <article>
        <PackageSearch />
        <div>
          <h3>照顾自己</h3>
          <p>去仓库使用食物、药品或娱乐用品。入夜时可自行选择配给。</p>
        </div>
        <button className="btn" onClick={() => open({ kind: 'base', tab: 'inventory' })}>
          打开仓库
        </button>
      </article>
    </div>
  )
}

const CAT_ORDER: Category[] = ['food', 'water', 'med', 'arms', 'armor', 'pack', 'material', 'tool', 'life']

function WarehouseGrid({
  g,
  open,
  send,
  initialQuery,
  onManageDevice,
  onGoBuild,
}: Actions & {
  initialQuery?: string
  onManageDevice: (id: DeviceId) => void
  onGoBuild: () => void
}) {
  const [search, setSearch] = useState(initialQuery || '')
  const [cat, setCat] = useState<Category | 'all'>(() => {
    if (initialQuery === '饮水') return 'water'
    if (initialQuery === '食物') return 'food'
    return 'all'
  })
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('category')

  const bag = useMemo(
    () =>
      Array.from(
        new Set([...Object.keys(g.nutrition.open), ...entries(g.inventory).map(([id]) => id)] as ItemId[])
      ),
    [g.inventory, g.nutrition.open]
  )

  const [selectedId, setSelectedId] = useState<ItemId | null>(() => bag[0] || null)

  const availableCats = useMemo(() => {
    const set = new Set<Category>()
    bag.forEach((id) => set.add(items[id].cat))
    return (Object.keys(categories) as Category[]).filter((c) => set.has(c))
  }, [bag])

  const filteredIds = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = bag.filter((id) => {
      const item = items[id]
      if (cat !== 'all' && item.cat !== cat) return false
      const meta = itemStatusMeta(g, id)
      if (statusFilter === 'expiring' && !meta.expiring) return false
      if (statusFilter === 'opened' && !meta.opened) return false
      if (statusFilter === 'lowDur' && !meta.lowDurability) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        categories[item.cat].toLowerCase().includes(q) ||
        id.toLowerCase().includes(q)
      )
    })

    return base.slice().sort((a, b) => {
      if (sortMode === 'size') {
        const fa = getItemFootprint(a)
        const fb = getItemFootprint(b)
        const diff = fb[0] * fb[1] - fa[0] * fa[1]
        if (diff !== 0) return diff
      } else if (sortMode === 'expiry') {
        const da = shelfLife(a) ? bestBefore(g, a) : 9999
        const db = shelfLife(b) ? bestBefore(g, b) : 9999
        if (da !== db) return da - db
      }
      return CAT_ORDER.indexOf(items[a].cat) - CAT_ORDER.indexOf(items[b].cat)
    })
  }, [bag, cat, statusFilter, search, sortMode, g])

  const activeId = selectedId && filteredIds.includes(selectedId) ? selectedId : filteredIds[0] || null
  const tier = warehouseTier(g)
  const totalOccupiedUnits = useMemo(
    () =>
      bag.reduce((sum, id) => {
        const [w, h] = getItemFootprint(id)
        return sum + w * h
      }, 0),
    [bag]
  )

  const actionLabel = (id: ItemId) =>
    items[id].hp ? '治疗' : items[id].food ? '即食' : items[id].water ? '即饮' : '使用'

  const canUseItem = (id: ItemId) => {
    const item = items[id]
    const h = g.hero
    return !!(
      item.water ||
      item.food ||
      (item.hp && h.hp < 100) ||
      (item.stamina && h.stamina < g.nutrition.maxStamina) ||
      (item.mind && h.mind < g.nutrition.maxMind)
    )
  }

  const buildMetaLines = (id: ItemId) => {
    const item = items[id]
    const meta = itemStatusMeta(g, id)
    const lines: string[] = []
    if (isDevice(id)) {
      lines.push(`设备编号：${id} · ${onSite(g, id) ? '已安装' : devices[id].slots >= 0 ? '需安装' : '随身工具'}`)
    }
    if (shelfLife(id)) {
      lines.push((meta.opened ? `已开封余 ${meta.openedAmount} 份 · ` : '') + `最早剩 ${bestBefore(g, id)} 天`)
    }
    if (meta.durability !== null) {
      lines.push(`耐久：${meta.durability}%${meta.equippedSlot ? ' · 已装备' : ''}`)
    }
    if (item.rare) lines.push('剧情物资 · 已安全保存')
    return lines
  }

  const cells: GridCellData[] = filteredIds.map((id) => {
    const item = items[id]
    const meta = itemStatusMeta(g, id)
    const count = g.inventory[id] || 0
    const metaLines = buildMetaLines(id)

    const usageHint = isDevice(id)
      ? '双击前往设施管理'
      : item.armor || item.slots || item.power
        ? '双击打开随身装备'
        : id === 'alcohol' || id === 'antibiotics'
          ? '伤口感染后可处置'
          : item.hp || item.mind || item.stamina
            ? item.hp
              ? `实际治疗 +${itemHealth(g, id)}`
              : '单击选中 · 双击直接使用'
            : planIds.some((k) => projects[k].need[id])
              ? '施工材料 · 双击前往施工'
              : '携带或存放生效'

    return {
      key: id,
      id,
      qty: count,
      qtyText: count > 0 ? `×${count}` : meta.opened ? '开封' : '×0',
      durability: meta.durability,
      equipped: !!meta.equippedSlot,
      badgeText: meta.badgeText,
      badgeTone: meta.badgeTone,
      warningBanner: meta.warningBanner,
      metaLines,
      usageHint,
    }
  })

  const renderPrimaryAction = (id: ItemId) => {
    const item = items[id]
    if (isDevice(id)) {
      return (
        <button className="btn small primary" onClick={() => onManageDevice(id)}>
          管理设备
        </button>
      )
    }
    if (item.armor || item.slots || item.power) {
      return (
        <button className="btn small primary" onClick={() => open({ kind: 'gear' })}>
          随身装备
        </button>
      )
    }
    if (id === 'alcohol' || id === 'antibiotics') {
      return <span className="hint">感染后可处置</span>
    }
    if (item.hp || item.mind || item.stamina) {
      const ok = canUseItem(id)
      return (
        <button
          className={'btn small' + (ok ? ' primary' : '')}
          onClick={() => send({ type: 'use', item: id })}
          aria-label={'使用' + item.name}
          disabled={!ok}
        >
          {actionLabel(id)}
        </button>
      )
    }
    if (planIds.some((k) => projects[k].need[id])) {
      return (
        <button className="btn small primary" onClick={onGoBuild}>
          去施工
        </button>
      )
    }
    return null
  }

  const handleDoubleClick = (cell: GridCellData) => {
    const id = cell.id
    const item = items[id]
    if (isDevice(id)) return onManageDevice(id)
    if (item.armor || item.slots || item.power) return open({ kind: 'gear' })
    if (id !== 'alcohol' && id !== 'antibiotics' && (item.hp || item.mind || item.stamina) && canUseItem(id)) {
      return send({ type: 'use', item: id })
    }
    if (planIds.some((k) => projects[k].need[id])) return onGoBuild()
  }

  const activeMeta = activeId ? itemStatusMeta(g, activeId) : null

  return (
    <>
      <InfectionControl g={g} send={send} />
      <WarehouseTierBar
        tier={tier}
        usedSlots={bag.length}
        occupiedUnits={totalOccupiedUnits}
        totalLabel={`已存 ${bag.length} 类物资${g.loose.food + g.loose.water > 0 ? ` · 散装 粮${g.loose.food}/水${g.loose.water}` : ''}`}
      />

      <div className="catalog-tools tac-toolbar">
        <div className="filter-row tac-filter-top">
          <label className="search-box">
            <Search size={16} />
            <input
              type="search"
              placeholder="搜索仓库物资名称、分类或用途…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                if (e.target.value !== '饮水' && e.target.value !== '食物') setCat('all')
              }}
            />
          </label>
          <div className="tac-sort-pills" role="group" aria-label="整备排序">
            <span className="tac-sort-label">
              <ArrowDownWideNarrow size={14} /> 整理
            </span>
            {(
              [
                ['category', '按分类'],
                ['size', '大件优先'],
                ['expiry', '临期优先'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={sortMode === k}
                onClick={() => setSortMode(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="tac-filter-bars">
          <div className="categories">
            <button type="button" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
              全部 ({bag.length})
            </button>
            {availableCats.map((c) => (
              <button
                type="button"
                key={c}
                data-category={c}
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
              >
                {categories[c]}
              </button>
            ))}
          </div>
          <div className="categories status-cats" aria-label="状态筛选">
            {(
              [
                ['all', '全部状态'],
                ['expiring', '临期预警'],
                ['opened', '已开封'],
                ['lowDur', '耐久偏低'],
              ] as const
            ).map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={statusFilter === key}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="tac-stash-workspace">
        <ItemGrid
          cells={cells}
          selectedKey={activeId}
          onSelect={(c) => setSelectedId(c.id)}
          onDoubleClick={handleDoubleClick}
          matrixCols={tier.cols}
          matrixRows={tier.rows}
          minSlots={tier.cols * tier.rows}
          boardTag={`${tier.code} // ${tier.title}`}
          className={`tier-board-${tier.level}`}
          ariaLabel="家庭仓库物资网格"
          emptyMessage="当前筛选条件下仓库没有物资。"
        />

        {activeId && activeMeta && (
          <div className="tac-side-column">
            <TacticalInspector
              id={activeId}
              qtyText={`×${g.inventory[activeId] || 0}${physicalUnit(activeId)}`}
              subtitle={`${categories[items[activeId].cat]} · ${items[activeId].spec}`}
              warning={activeMeta.warningBanner}
              durability={activeMeta.durability}
              metaLines={buildMetaLines(activeId)}
              actions={renderPrimaryAction(activeId)}
            />
            <div className={`tac-facility-card ${tier.theme}`}>
              <div className="tac-fac-head">
                <span>FACILITY // 仓储阶级</span>
                <b>Lv.{tier.level} / 3</b>
              </div>
              <p>{tier.upgradeHint}</p>
              {tier.level < 3 && (
                <button type="button" className="btn small" onClick={onGoBuild}>
                  前往加固升级 ({g.built.length} 项已建)
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="hint inventory-hint">
        悬停查看详情，单击检视物资，双击直接执行使用/管理/施工。每次最多吃喝 1 份，整包装与开封品保质期分别计算。
      </p>
    </>
  )
}

export function Base({
  g,
  open,
  send,
  initial,
  initialQuery,
  startSection,
  startDevice,
  startPlan,
}: Actions & {
  initial: BaseTab
  initialQuery?: string
  startSection?: SectionKey
  startDevice?: DeviceId
  startPlan?: PlanId
}) {
  const [tab, switchTo] = useState(initial)
  const [target, setTarget] = useState(startDevice)
  const [section, setSection] = useState<SectionKey>(startSection || 'water')
  const setTab = (next: BaseTab) => {
    switchTo(next)
    document.querySelector('.base-modal .modal-body')?.scrollTo({ top: 0 })
  }
  const post = inCrisis(g)

  return (
    <Modal
      size="lg"
      className="base-modal"
      title="我的家"
      icon={House}
      close={() => open(null)}
      eyebrow={
        <span className="shop-status">
          <Timer size={14} />
          {timeText(g.seconds)}
          <span>健康 {g.hero.hp}</span>
          <span>体力 {g.hero.stamina}</span>
          <span>精神 {g.hero.mind}</span>
        </span>
      }
    >
      <Tabs<BaseTab>
        value={tab}
        set={setTab}
        options={[
          {
            key: 'inventory',
            label: (
              <>
                <Warehouse size={16} />
                物资仓库
              </>
            ),
          },
          {
            key: 'build',
            label: (
              <>
                <Hammer size={16} />
                房屋加固
              </>
            ),
          },
          {
            key: 'workshop',
            label: (
              <>
                <Wrench size={16} />
                设施管理
              </>
            ),
          },
          {
            key: 'rest',
            label: (
              <>
                <BedDouble size={16} />
                居家休整
              </>
            ),
          },
        ]}
      />
      <div className="base-counts">
        <span>
          <PixelIcon name="food" />
          食物 <b>{supply(g, 'food')}</b> 份
        </span>
        <span>
          <PixelIcon name="water" />
          饮水 <b>{supply(g, 'water')}</b> 份
        </span>
        <span>
          <PixelIcon name="shield" />
          防御{' '}
          <b>
            {g.guard}/{maxGuard(g)}
          </b>
        </span>
        {post ? (
          <button className="quiet" onClick={() => open({ kind: 'ration' })}>
            调整配给
          </button>
        ) : (
          <button className="quiet" onClick={() => open({ kind: 'shop', shop: 'online' })}>
            <ShoppingCart size={15} />
            去采购
          </button>
        )}
      </div>
      {tab === 'inventory' && (
        <WarehouseGrid
          g={g}
          open={open}
          send={send}
          initialQuery={initialQuery}
          onManageDevice={(id) => {
            setTarget(id)
            setSection(groupKey[id[0]])
            setTab('workshop')
          }}
          onGoBuild={() => setTab('build')}
        />
      )}
      {tab === 'workshop' && (
        <Workshop {...{ g, open, send }} initial={section} target={target} build={() => setTab('build')} />
      )}
      {tab === 'build' && <TechTree {...{ g, open, send, startPlan }} />}
      {tab === 'rest' && (
        <Rest
          {...{
            g,
            open: (next) => {
              if (next?.kind === 'base') setTab(next.tab)
              else open(next)
            },
            send,
          }}
        />
      )}
    </Modal>
  )
}
