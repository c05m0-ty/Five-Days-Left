import {
  Backpack,
  Brain,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  CloudFog,
  CloudRain,
  DoorOpen,
  Droplets,
  Eye,
  EyeOff,
  Flag,
  HeartPulse,
  Home,
  MapPinned,
  Moon,
  NotebookText,
  PackageOpen,
  ScanEye,
  Shield,
  Shirt,
  Skull,
  Sun,
  ThermometerSun,
  Utensils,
  Wheat,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { armorPoints, equipped, infectionRisk } from '../game/combat'
import { condition } from '../game/homestead'
import { dayText, capacity, inCrisis, maxGuard, nightThreat, rationNeed, readiness, incoming } from '../game/rules'
import { armorIds, packIds, items, weaponIds, type ItemId } from '../game/items'
import { itemStatusMeta } from '../game/uiHelpers'
import { findScene } from '../game/events'
import { duration } from '../game/time'
import { regions, weatherData, perks } from '../game/world'
import { readyToFinish } from '../game/campaign'
import { Modal, Portrait, cssVars, type Actions, type Panel } from './common'
import type { Game } from '../game/state'
import { RoomTabs } from './HomeScene'
import type { Room } from '../art/interior'
import { ItemSprite } from './icons'
import { ItemGrid, TacticalInspector, type GridCellData } from './ItemGrid'
import { currentArea } from '../game/areas'

export function Incident({ g, send }: Pick<Actions, 'g' | 'send'>) {
  const ev = g.event
  if (!ev || ev.reviewing || g.battle || g.end || g.report) return null
  return (
    <button
      className={'alert-chip' + (ev.closing ? ' urgent' : '')}
      aria-label="处理突发事件"
      onClick={() => send({ type: 'respond' })}
    >
      <CircleAlert size={21} />
      <span>
        <b>{findScene(ev.id).title}</b>
        <small>{ev.closing ? '入夜前待处理' : ev.left > 25 ? '提前预警' : '突发事件'} · 点击处理</small>
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
export function InfectionControl({ g, send }: Pick<Actions, 'g' | 'send'>) {
  if (!g.infection) return null
  const t = g.infection
  return (
    <section className="contamination">
      <h3>
        <CircleAlert size={16} />
        伤口感染　剩余 {duration(t.left)}
      </h3>
      <p>
        累计受伤 {g.wounds} 次 · 当前超时尸变风险 {infectionRisk(g)}%。今晚休息会越过期限。
      </p>
      <div>
        {(['alcohol', 'antibiotics'] as const).map((id) => {
          const done = id === 'alcohol' ? t.clean : t.treated
          return (
            <button
              key={id}
              className="btn small"
              disabled={!g.inventory[id] || done}
              onClick={() => send({ type: 'use', item: id })}
            >
              {items[id].name} {done ? '✓ 已处置' : '×' + (g.inventory[id] || 0)}
            </button>
          )
        })}
      </div>
      <small>两项均完成可解除感染。仅为虚构游戏规则。</small>
    </section>
  )
}
export function Gear({ g, open, send }: Actions) {
  const allGearIds = useMemo(() => {
    const owned = [...armorIds, ...packIds, ...weaponIds].filter((k) => !!g.inventory[k])
    return owned
  }, [g.inventory])

  const [order, setOrder] = useState<ItemId[]>([])
  const [selectedId, setSelectedId] = useState<ItemId | null>(() => allGearIds[0] || null)
  const [draggedId, setDraggedId] = useState<ItemId | null>(null)

  const orderedIds = useMemo(() => {
    const kept = order.filter((id) => allGearIds.includes(id))
    const added = allGearIds.filter((id) => !kept.includes(id))
    return [...kept, ...added]
  }, [order, allGearIds])

  const activeId = selectedId && orderedIds.includes(selectedId) ? selectedId : orderedIds[0] || null
  const cap = capacity(g)

  const slotOf = (id: ItemId): 'suit' | 'bag' | null =>
    armorIds.includes(id as (typeof armorIds)[number])
      ? 'suit'
      : packIds.includes(id as (typeof packIds)[number])
        ? 'bag'
        : null

  const cells: GridCellData[] = orderedIds.map((id) => {
    const item = items[id]
    const dur = condition(g, id)
    const slot = slotOf(id)
    const isEq = !!(slot && equipped(g, slot) === id)
    const meta = itemStatusMeta(g, id)
    return {
      key: id,
      id,
      qty: g.inventory[id] || 0,
      durability: dur,
      equipped: isEq,
      badgeText: isEq ? '已装备' : dur < 40 ? (dur === 0 ? '已损坏' : `耐久 ${dur}%`) : meta.badgeText,
      badgeTone: isEq ? 'good' : dur < 40 ? 'danger' : meta.badgeTone,
      warningBanner: meta.warningBanner,
      metaLines: [
        `耐久：${dur}%`,
        slot === 'suit'
          ? `护甲：${armorPoints(g, id)} / ${item.armor}`
          : slot === 'bag'
            ? `搜索容量：${item.slots} 格`
            : `防身：${item.power} · 噪声 +${item.noise}`,
      ],
      usageHint: slot ? (isEq ? '当前已装备' : '可点击装备或拖动整理格位') : '外出搜索前可选择携带',
      actionHint: slot ? '双击快速装备/卸下' : '拖动调整格位',
      draggable: true,
    }
  })

  const handleDropReorder = (targetIndex: number, e: DragEvent<HTMLElement>) => {
    const fromId = (e.dataTransfer.getData('text/plain') || draggedId) as ItemId | null
    if (!fromId || !orderedIds.includes(fromId)) return
    const next = orderedIds.filter((id) => id !== fromId)
    next.splice(Math.min(targetIndex, next.length), 0, fromId)
    setOrder(next)
    setDraggedId(null)
  }

  const activeItem = activeId ? items[activeId] : null
  const activeSlot = activeId ? slotOf(activeId) : null
  const activeDur = activeId ? condition(g, activeId) : 0
  const activeEquipped = !!(activeId && activeSlot && equipped(g, activeSlot) === activeId)
  const eqSuit = equipped(g, 'suit')
  const eqBag = equipped(g, 'bag')
  const topWeapon = weaponIds
    .filter((id) => !!g.inventory[id] && condition(g, id) > 0)
    .sort((a, b) => (items[b].power || 0) - (items[a].power || 0))[0]

  return (
    <Modal
      title="随身装备"
      size="lg"
      className="gear-modal"
      eyebrow={`护甲 ${armorPoints(g)}　·　携带容量 ${cap} 格　·　装备 ${orderedIds.length} 件`}
      icon={Backpack}
      close={() => open(null)}
    >
      <InfectionControl {...{ g, send }} />
      {g.visit && <p className="hint">外出时可处理伤口。更换防护服、背包和备用装备请先回家。</p>}

      <div className="gear-loadout-strip" aria-label="当前穿戴槽位">
        <div className={'loadout-slot' + (eqSuit ? ' active' : '')} onClick={() => eqSuit && setSelectedId(eqSuit)}>
          <div className="loadout-art">{eqSuit ? <ItemSprite id={eqSuit} size={36} /> : <Shirt size={24} />}</div>
          <div className="loadout-meta">
            <small>ARMOR RIG // 防护服槽</small>
            <b>{eqSuit ? items[eqSuit].name : '未穿戴防护服'}</b>
            <span>{eqSuit ? `护甲 ${armorPoints(g, eqSuit)}/${items[eqSuit].armor} · 耐久 ${condition(g, eqSuit)}%` : '基础无护甲保护'}</span>
          </div>
        </div>
        <div className={'loadout-slot' + (eqBag ? ' active' : '')} onClick={() => eqBag && setSelectedId(eqBag)}>
          <div className="loadout-art">{eqBag ? <ItemSprite id={eqBag} size={36} /> : <Backpack size={24} />}</div>
          <div className="loadout-meta">
            <small>RAID PACK // 背包槽</small>
            <b>{eqBag ? items[eqBag].name : '随身口袋（默认）'}</b>
            <span>{eqBag ? `搜索容量 ${items[eqBag].slots} 格 · 耐久 ${condition(g, eqBag)}%` : `基础搜索容量 ${cap} 格`}</span>
          </div>
        </div>
        <div className={'loadout-slot' + (topWeapon ? ' active' : '')} onClick={() => topWeapon && setSelectedId(topWeapon)}>
          <div className="loadout-art">{topWeapon ? <ItemSprite id={topWeapon} size={36} /> : <Shield size={24} />}</div>
          <div className="loadout-meta">
            <small>PRIMARY // 主力防身</small>
            <b>{topWeapon ? items[topWeapon].name : '未持有防身武器'}</b>
            <span>
              {topWeapon
                ? `防身 ${items[topWeapon].power} · 噪声 +${items[topWeapon].noise} · 耐久 ${condition(g, topWeapon)}%`
                : '搜索出发前可选择武器'}
            </span>
          </div>
        </div>
      </div>

      <section className="gear-type" aria-label="随身装备网格">
        <h3>
          <Backpack size={18} />
          战术装备与背包矩阵
          <small>
            已存 {orderedIds.length} 件装备 · 支持双击穿脱与拖拽整理坐标
          </small>
        </h3>
        <div className="tac-stash-workspace">
          <ItemGrid
            cells={cells}
            selectedKey={activeId}
            onSelect={(c) => setSelectedId(c.id)}
            onDoubleClick={(c) => {
              if (g.visit) return
              const slot = slotOf(c.id)
              if (!slot) return
              const eq = equipped(g, slot) === c.id
              if (!eq && !condition(g, c.id)) return
              send({ type: 'equip', slot, item: eq ? null : c.id })
            }}
            matrixCols={7}
            matrixRows={4}
            minSlots={28}
            lockedSlots={Math.max(0, 12 - cap)}
            boardTag={`LOADOUT // 随身战术整备矩阵（搜索容量 ${cap} 格）`}
            ariaLabel="随身装备网格"
            emptyMessage="尚未持有防护服、背包或武器。可在市场、五金店、网购或外出搜索中获取。"
            draggable
            onDragStartCell={(c, e) => {
              setDraggedId(c.id)
              e.dataTransfer.setData('text/plain', c.id)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDropCell={handleDropReorder}
          />

          {activeId && activeItem && (
            <TacticalInspector
              id={activeId}
              qtyText={`×${g.inventory[activeId] || 0}`}
              subtitle={`${activeItem.spec} · 耐久 ${activeDur}%${(g.inventory[activeId] || 0) > 1 ? ` · 备用 ${g.inventory[activeId]! - 1} 件` : ''}`}
              description={
                activeItem.armor
                  ? `护甲 ${armorPoints(g, activeId)} / ${activeItem.armor} · 先吸收伤害，破损后才扣健康`
                  : activeItem.slots
                    ? `搜索容量 ${activeItem.slots} 格 · 装备生效`
                    : activeItem.text
              }
              warning={itemStatusMeta(g, activeId).warningBanner}
              durability={activeDur}
              actions={
                !activeDur && (g.inventory[activeId] || 0) > 1 ? (
                  <button
                    className="btn small primary"
                    disabled={!!g.visit}
                    onClick={() => send({ type: 'replaceGear', item: activeId })}
                  >
                    换备用
                  </button>
                ) : (
                  activeSlot && (
                    <button
                      className={'btn small' + (activeEquipped ? ' gold' : ' primary')}
                      disabled={!!g.visit || (!activeEquipped && !activeDur)}
                      onClick={() => send({ type: 'equip', slot: activeSlot, item: activeEquipped ? null : activeId })}
                    >
                      {activeEquipped ? '卸下' : activeDur ? '装备' : '已损坏'}
                    </button>
                  )
                )
              }
            />
          )}
        </div>
      </section>

      {!g.visit && (
        <div className="row wrap">
          <button className="btn" onClick={() => open({ kind: 'base', tab: 'workshop', section: 'tools' })}>
            工坊检修
          </button>
          <button
            className="btn"
            onClick={() => open({ kind: 'base', tab: 'workshop', section: 'comfort', device: 'H06' })}
          >
            缝补衣物与背包
          </button>
          {!g.inventory.H06 && <small className="hint">缝补需要手动缝纫工具包和布料</small>}
        </div>
      )}
    </Modal>
  )
}
function Chip({
  Icon,
  label,
  shortLabel,
  value,
  help,
  percent = 100,
  color = 'var(--gold)',
  act,
  children,
}: {
  Icon: LucideIcon
  label: string
  shortLabel?: string
  value: ReactNode
  help: string
  percent?: number
  color?: string
  act: () => void
  children?: ReactNode
}) {
  return (
    <button className="field-chip" aria-label={label} style={cssVars({ '--chip': color })} onClick={act}>
      {children || <Icon size={21} />}
      {shortLabel && <span className="chip-label">{shortLabel}</span>}
      <b>{value}</b>
      <i>
        <em style={{ width: Math.min(100, Math.max(0, percent)) + '%' }} />
      </i>
      <span role="tooltip">
        <strong>{label}</strong>
        {help}
      </span>
    </button>
  )
}
export function Rail({ g, open, right = false }: { g: Game; open: Actions['open']; right?: boolean }) {
  const h = g.hero,
    n = g.nutrition,
    t = n.today,
    post = inCrisis(g),
    status = readiness(g)
  const need = rationNeed(g, 'full'),
    guard = maxGuard(g),
    danger = nightThreat(g)
  const openStatus = (focus: 'overview' | 'hp' | 'stamina' | 'mind' = 'overview') => () =>
    open({ kind: 'status', focus })
  const openPanel = (panel: Panel) => () =>
    g.visit && panel.kind !== 'gear' && panel.kind !== 'guide' && panel.kind !== 'status'
      ? open({ kind: 'status', focus: 'overview' })
      : open(panel)
  const bag = equipped(g, 'bag')
  if (!right)
    return (
      <section className="field-rail left" aria-label="人物">
        <Chip
          label="人物详情"
          value={h.name}
          help={h.age + ' 岁 · ' + perks[h.perk].name + '。' + perks[h.perk].text}
          Icon={ScanEye}
          act={openStatus('overview')}
        >
          <Portrait hero={h} />
        </Chip>
        <Chip
          label="健康"
          shortLabel="健康"
          Icon={HeartPulse}
          value={h.hp}
          percent={h.hp}
          help={h.hp + ' / 100　' + (g.infection ? '感染待处理' : '伤口 ' + g.wounds + ' 次') + ' · 点击查看药品'}
          act={openStatus('hp')}
          color="#f0846b"
        />
        <Chip
          label="体力"
          shortLabel="体力"
          Icon={Zap}
          value={h.stamina}
          percent={(h.stamina / n.maxStamina) * 100}
          help={h.stamina + ' / ' + n.maxStamina + '　次晨膳食加成 +' + n.bonus.stamina + ' · 点击查看补给'}
          act={openStatus('stamina')}
          color="#e5bd59"
        />
        <Chip
          label="精神"
          shortLabel="精神"
          Icon={Brain}
          value={h.mind}
          percent={(h.mind / n.maxMind) * 100}
          help={h.mind + ' / ' + n.maxMind + '　上限由前一天进食量决定 · 点击查看调节物品'}
          act={openStatus('mind')}
          color="#81c4cd"
        />
        <Chip
          label="进食"
          shortLabel="进食"
          Icon={Utensils}
          value={post ? t.food + '/' + need.food : '正常'}
          percent={post ? (t.food * 100) / need.food : 100}
          help={
            post
              ? '今日食物 ' + t.food + ' / ' + need.food + ' 份 · 饮水 ' + t.water + ' 份。进食量与体力独立计算。'
              : '灾前餐饮正常供应，不动用储备口粮。'
          }
          act={openPanel(post ? { kind: 'ration' } : { kind: 'base', tab: 'inventory' })}
          color="#91bf79"
        />
        <Chip
          label="护甲"
          shortLabel="护甲"
          Icon={Shirt}
          value={armorPoints(g)}
          help={
            (equipped(g, 'suit') ? items[equipped(g, 'suit')!].name : '无防护服') +
            ' · ' +
            (bag ? items[bag].name : '随身携带') +
            ' ' +
            capacity(g) +
            ' 格'
          }
          act={openPanel({ kind: 'gear' })}
          color="#b6b4da"
        />
      </section>
    )
  return (
    <section className="field-rail right" aria-label="住所">
      <Chip
        label="食物储备"
        shortLabel="食物"
        Icon={Wheat}
        value={status.food}
        percent={(status.food * 100) / status.goal.food}
        help={'家中 ' + status.food + ' 份 · 在途 ' + incoming(g, 'food') + ' 份'}
        act={openPanel({ kind: 'base', tab: 'inventory', query: '食物' })}
      />
      <Chip
        label="饮水储备"
        shortLabel="饮水"
        Icon={Droplets}
        value={status.water}
        percent={(status.water * 100) / status.goal.water}
        help={'家中 ' + status.water + ' 份 · 在途 ' + incoming(g, 'water') + ' 份'}
        act={openPanel({ kind: 'base', tab: 'inventory', query: '饮水' })}
        color="#7bcfea"
      />
      <Chip
        label="住所防御"
        shortLabel="防御"
        Icon={Shield}
        value={g.guard}
        percent={(g.guard * 100) / guard}
        help={g.guard + ' / ' + guard + '　点击查看分阶段加固'}
        act={openPanel({ kind: 'base', tab: 'build' })}
        color="#a2cc8d"
      />
      {post ? (
        <Chip
          label="今晚冲击"
          shortLabel="冲击"
          Icon={Skull}
          value={danger.low + '–' + danger.high}
          help={(danger.wave ? '尸潮预警' : '游荡尸群') + ' · 噪声 ' + g.noise + '，防线被突破将进入守家战斗。'}
          act={openPanel({ kind: 'ration' })}
          color="var(--red)"
        />
      ) : (
        <Chip
          label="备灾清单"
          shortLabel="可撑"
          Icon={ClipboardList}
          value={status.days + '天'}
          help={'现有储备约可维持 ' + status.days + ' 天。查看施工备料清单。'}
          act={openPanel({ kind: 'prepare' })}
        />
      )}
      {!post ? (
        <Chip
          label="在途订单"
          shortLabel="在途"
          Icon={PackageOpen}
          value={g.orders.length}
          help={g.orders.length + ' 批在途，爆发时物流中断。'}
          act={openPanel({ kind: 'shop', shop: 'orders' })}
          color="#b8c7c0"
        />
      ) : (
        <Chip
          label="行动记录"
          shortLabel="日志"
          Icon={NotebookText}
          value={g.log.length}
          help={g.log[0]?.text || '查看日记'}
          act={openPanel({ kind: 'guide', tab: 'log' })}
        />
      )}
      <Chip
        label="生存目标"
        shortLabel="目标"
        Icon={Flag}
        value={readyToFinish(g) ? '达成' : '进度'}
        help={readyToFinish(g) ? '已满足地区结局，点击完成' : '查看本局可用的胜利方式和进度'}
        act={openPanel({ kind: 'goals' })}
      />
    </section>
  )
}
export function SceneBar({
  g,
  map,
  room,
  setRoom,
  pins,
  toggle,
  send,
}: {
  g: Game
  map: boolean
  room: Room
  setRoom: (room: Room) => void
  pins: boolean
  toggle: () => void
  send: Actions['send']
}) {
  const site = g.visit && g.world.sites.find((s) => s.id === g.visit!.place)
  const area = site && currentArea(g, site.id)
  const Weather = { fog: CloudFog, rain: CloudRain, clear: Sun, heat: ThermometerSun }[g.weather]
  return (
    <header className="scene-bar">
      <div className="where">
        <MapPinned size={16} />
        {regions[g.config.region].place}
        <ChevronRight size={13} />
        <b>{site?.name || (map ? '街区地图' : '我的家')}</b>
      </div>
      {site ? (
        <div className="location-crumb">
          <button className="quiet" disabled={!area} onClick={() => send({ type: 'enter', area: null })}>
            分区地图
          </button>
          {area && (
            <>
              <ChevronRight size={14} />
              <b>{area.title}</b>
            </>
          )}
        </div>
      ) : !map ? (
        <RoomTabs {...{ g, room, setRoom }} />
      ) : (
        <span className="map-tip">点击地点规划往返 · 滚轮缩放 · 拖动平移</span>
      )}
      <div className="weather" title={weatherData[g.weather].help}>
        <Weather size={16} />
        {weatherData[g.weather].name}
        {!map && (
          <button
            title={pins ? '隐藏交互提示' : '显示交互提示'}
            aria-label={pins ? '隐藏交互提示' : '显示交互提示'}
            onClick={toggle}
          >
            {pins ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>
        )}
      </div>
    </header>
  )
}
export function LocationEnd({ g, open, map, setMap, send }: Actions & { map: boolean; setMap: (on: boolean) => void }) {
  return (
    <>
      {g.visit ? (
        <button className="scene-action go" onClick={() => send({ type: 'return' })}>
          <Home size={18} />
          返回家中
        </button>
      ) : (
        <button className="scene-action go" aria-keyshortcuts="M" data-world onClick={() => setMap(!map)}>
          {map ? <Home size={18} /> : <MapPinned size={18} />}
          {map ? '回到家中' : '街区地图'}
          <kbd>M</kbd>
        </button>
      )}
      {g.visit ? (
        <button className="scene-action" onClick={() => open({ kind: 'gear' })}>
          <Backpack size={18} />
          随身装备
        </button>
      ) : (
        <button className="scene-action night-action" onClick={() => open({ kind: 'closeDay' })}>
          <Moon size={18} />
          {inCrisis(g) ? '进入夜晚' : '结束今天'}
        </button>
      )}
    </>
  )
}
export function ReturnControls({ g }: Actions) {
  const site = g.world.sites.find((s) => s.id === g.visit?.place)!
  return (
    <div className="local-foot">
      <span>
        <DoorOpen size={16} /> {site.name}　已预留返程
      </span>
      <span>{inCrisis(g) ? '可搜索 ' + site.rooms + ' 处' : '踩点 ' + (g.survey[site.id]?.length || 0) + ' 区'}</span>
    </div>
  )
}

export function CompactLog({ g, open }: Pick<Actions, 'g' | 'open'>) {
  return (
    <button className="compact-log" aria-label="展开行动记录" onClick={() => open({ kind: 'guide', tab: 'log' })}>
      <span>
        <NotebookText size={15} />
        行动记录 <ChevronRight size={15} />
      </span>
      {g.log.slice(0, 3).map((entry, i) => (
        <span key={i}>
          <small>{dayText(entry.day)}</small>
          <span className={entry.tone}>{entry.text}</span>
        </span>
      ))}
    </button>
  )
}
