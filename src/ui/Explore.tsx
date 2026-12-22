import { areasFor, entryBlock, currentArea, surveyed } from '../game/areas'
import { condition } from '../game/homestead'
import { duration } from '../game/time'
import { riskDiscount, familiarity } from '../game/jobs'
import { storySources, searchArea } from '../game/economy'
import { clueIds, medicalClues } from '../game/items'
import { cargo, cargoSummary, packingCost, travelBlock } from '../game/transport'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import {
  Backpack,
  Check,
  ChevronDown,
  ChevronRight,
  Footprints,
  House,
  MapPin,
  MapPinned,
  PackageOpen,
  Shield,
  Skull,
  Timer,
  Volume2,
  Zap,
} from 'lucide-react'
import { ItemGrid, type GridCellData } from './ItemGrid'
import { placeInfo, type Site, weatherData } from '../game/world'
import { entries, bagSize, items, type ItemId } from '../game/items'
import { energyCost, journeyFor, routeNote, fmtMeters, type Way } from '../game/navigation'
import { Planner, RouteMap } from './Journey'
import { inCrisis, routeInfo, timeText, tripPlan, weapons } from '../game/rules'
import { Cost, Modal, Tabs, type Actions } from './common'
import { placeIcon } from './icons'
import type { Game, Route } from '../game/state'
import { mapSurface } from '../art/town'
import { T } from '../game/land'

function PlaceArt({ site, g }: { site: Site; g: Game }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const crisis = inCrisis(g)
  const guard = Number(g.built.includes('boards')) + Number(g.built.includes('fence') || g.built.includes('wall'))
  useEffect(() => {
    let active = true
    void mapSurface(g.world, crisis, guard).then((surface) => {
      if (!active || !canvas.current) return
      const d = Math.max(site.w, site.h) * T + 4
      const ctx = canvas.current.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(surface, site.x * 2 - d, site.y * 2 - d, d * 2, d * 2, 0, 0, 176, 176)
    })
    return () => {
      active = false
    }
  }, [g.world.seed, g.world.region, site.id, crisis, guard])
  return <canvas width={176} height={176} ref={canvas} className="place-art" aria-hidden />
}
function TripCost({ plan, g }: { plan: ReturnType<typeof tripPlan>; g: Game }) {
  return (
    <div className="trip-cost">
      <span className={plan.risk >= 45 ? 'bad' : plan.risk >= 25 ? 'gold' : 'good'}>
        <Skull size={16} />
        遇袭 <b>{plan.risk}%</b>
      </span>
      <span className={plan.time > g.seconds ? 'bad' : ''}>
        <Timer size={16} />
        时间 <b>{duration(plan.time)}</b>
      </span>
      <span className={plan.stamina > g.hero.stamina ? 'bad' : ''}>
        <Zap size={16} />
        体力 <b>{plan.stamina}</b>
      </span>
      <span>
        <Volume2 size={16} />
        噪声 <b>+{plan.noise}</b>
      </span>
    </div>
  )
}
export function Sites({ g, open }: Actions) {
  const arm = weapons(g)[0] || null
  return (
    <Modal
      title="选择搜索地点"
      icon={MapPinned}
      close={() => open(null)}
      eyebrow={weatherData[g.weather].name + ' · ' + weatherData[g.weather].help}
    >
      <div className="site-list">
        {g.world.sites.slice(1).map((site) => {
          const Icon = placeIcon[site.id]
          const risk = tripPlan(g, site, 'rush', arm).risk
          return (
            <button key={site.id} disabled={!site.rooms} onClick={() => open({ kind: 'place', place: site.id })}>
              <Icon size={23} />
              <span>
                <b>{site.name}</b>
                <small>
                  {fmtMeters(journeyFor(g, site).meters)} · {placeInfo[site.id].resources}
                </small>
              </span>
              <em>{site.rooms ? `余 ${site.rooms} 处` : '搜空'}</em>
              <strong className={risk >= 45 ? 'bad' : 'gold'}>遇袭 {risk}%</strong>
              <ChevronRight size={16} />
            </button>
          )
        })}
      </div>
      <p className="hint">按最快路线、快搜和当前最强武器预估。每过七夜，部分搜过的地点会开放新区域。</p>
    </Modal>
  )
}

export function Place({ g, site, open, send }: Actions & { site: Site }) {
  const post = inCrisis(g),
    info = placeInfo[site.id],
    Icon = placeIcon[site.id]
  const [way, set] = useState<Way>()
  const journey = journeyFor(g, site, way)
  const preview = { g, site, journey, set }
  const energy = energyCost(g, journey.energy)
  const zones = areasFor(g, site.id)
  const clues = clueIds.filter(
    (id) => !g.inventory[id] && g.pool.includes(id) && storySources[id].sites.includes(site.id)
  )
  const block =
    entryBlock(g, site) ||
    travelBlock(g, journey) ||
    (journey.time >= g.seconds ? '今日剩余时间不足' : energy > g.hero.stamina ? '体力不足' : '')
  return (
    <Modal
      title={site.name}
      className="travel-modal"
      icon={Icon}
      close={() => open(null)}
      size="lg"
      eyebrow={
        <span className="shop-status">
          <MapPin size={14} />
          {weatherData[g.weather].name}
          <Timer size={14} />
          {timeText(g.seconds)}
          <span>体力 {g.hero.stamina}</span>
        </span>
      }
      footer={
        <>
          <button className="btn" onClick={() => open(null)}>
            返回
          </button>
          <button
            className="btn primary"
            disabled={!!block}
            onClick={() => send({ type: 'arrive', place: site.id, way: journey.way })}
          >
            <Footprints size={17} />
            前往{site.name} <Cost time={journey.time} energy={energy} />
          </button>
        </>
      }
    >
      <div className="place-layout">
        <div className="place-left">
          <RouteMap {...preview} />
          <div className="site-intro">
            <PlaceArt site={site} g={g} />
            <div>
              <h3>{info.resources}</h3>
              <p>{post ? '余 ' + site.rooms + ' 处。' + weatherData[g.weather].help : info.hint}</p>
              {!!clues.length && <p className="gold">剧情线索 · {clues.map((k) => medicalClues[k]).join('、')}</p>}
              {!!familiarity(g, site.id) && (
                <p className="good">
                  打工熟悉度 {familiarity(g, site.id)}/5，遇袭率 −{riskDiscount(g, site.id)} 个百分点。
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="place-right">
          <Planner {...preview} />
          <h3>抵达后可进入</h3>
          <div className="zone-list">
            {zones.map((a) => (
              <span key={a.key}>
                {surveyed(g, site, a) && <Check size={13} />}
                {a.title}
                {!post && a.job && <small>零工</small>}
                {!post && a.counter && <small>采购</small>}
              </span>
            ))}
          </div>
          <p className="hint">
            出发时一次扣除往返路程。
            {post ? '进入具体区域，再选择搜索方式和武器。' : '进入对应区域后才能踩点，或在柜台采购、接班。'}
          </p>
          {!!block && <p className="bad">{block}</p>}
        </div>
      </div>
    </Modal>
  )
}

export function ZoneSearch({ g, open, send }: Actions) {
  const site = g.world.sites.find((s) => s.id === g.visit!.place)!
  const arms = weapons(g)
  const [weapon, select] = useState<ItemId | null>(arms[0] || null)
  const [route, setRoute] = useState<Route>('rush')
  const [focus, setFocus] = useState(false)
  const journey = journeyFor(g, site, g.visit!.way)
  const area = searchArea(g, site.id)
  const plan = tripPlan(g, site, route, weapon, 0, journey.way, focus)
  const left = !site.rooms
    ? '已搜空'
    : plan.time > g.seconds
      ? '时间不足'
      : plan.stamina > g.hero.stamina
        ? '体力不足'
        : ''
  return (
    <Modal
      title={currentArea(g, site.id)?.title + ' · 搜索准备'}
      icon={Footprints}
      close={() => open(null)}
      eyebrow={site.name + ' · ' + timeText(g.seconds) + ' · 体力 ' + g.hero.stamina}
      footer={
        <>
          <button className="btn" onClick={() => open(null)}>
            返回区域
          </button>
          <button
            className="btn primary"
            disabled={!!left}
            onClick={() => send({ type: 'depart', place: site.id, weapon, route, focus, way: journey.way })}
          >
            {left || '开始搜索'}
          </button>
        </>
      }
    >
      {surveyed(g, site) && <p className="good">本区已踩点，遇袭率降低 12 个百分点，首轮额外搜索一件。</p>}
      <div className="expedition-options">
        <div className="weapon-row">
          <Shield size={17} />
          携带武器
          <label className="select-wrap">
            <select
              aria-label="携带武器"
              value={weapon || ''}
              onChange={(e) => select((e.target.value || null) as ItemId | null)}
            >
              {arms.map((id) => (
                <option key={id} value={id}>
                  {items[id].name}　防身 {items[id].power} / 耐久 {condition(g, id)}% / 噪声 +{items[id].noise}
                </option>
              ))}
              <option value="">空手　无额外噪声</option>
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
        <Tabs<Route>
          options={(Object.keys(routeInfo) as Route[]).map((key) => ({ key, label: routeInfo[key].name }))}
          set={setRoute}
          value={route}
        />
        <p className="hint">
          {routeInfo[route].text}。预计收获 {plan.gain} 件左右，此路线可携带 {cargo(g, journey, {}).max} 件，含{' '}
          {cargo(g, journey, {}).slots} 个大件位。
        </p>
        {area && (
          <label className="focus-row">
            <input type="checkbox" checked={focus} onChange={(e) => setFocus(e.target.checked)} />
            <span>
              细搜{area.name} · 每处多花约 18 分钟和 5 体力
              <small>成功时优先带回一件相关物品，剧情线索优先。</small>
            </span>
          </label>
        )}
        <h3>
          本区搜索 <small>往返已付，以下为现场消耗</small>
        </h3>
        <TripCost g={g} plan={plan} />
      </div>
    </Modal>
  )
}
export function Expedition({ g, send }: Actions) {
  const t = g.trip!
  const site = g.world.sites.find((s) => s.id === t.place)!
  const plan = tripPlan(g, site, t.route, t.weapon, t.steps)
  const journey = journeyFor(g, site, t.way)
  const cap = cargo(g, journey, t.bag)
  const full = bagSize(t.bag) >= cap.max
  const [selectedBag, setSelectedBag] = useState<ItemId | null>(null)
  const [selectedGround, setSelectedGround] = useState<ItemId | null>(null)

  const blocked = !site.rooms
    ? '已搜空'
    : full
      ? '背包已满'
      : g.seconds < plan.time
        ? '时间不足'
        : g.hero.stamina < plan.stamina
          ? '体力不足'
          : ''

  const bagCells: GridCellData[] = entries(t.bag).map(([item, n]) => ({
    key: 'bag-' + item,
    id: item,
    qty: n,
    usageHint: '已在随身背包中，撤离时将带回家',
    actionHint: '拖至右侧或点击“放下”腾出格位',
    draggable: true,
    cellFooter: (
      <button
        type="button"
        className="btn small"
        aria-label={'放下' + items[item].name}
        onClick={() => send({ type: 'drop', item })}
      >
        放下
      </button>
    ),
  }))

  const groundCells: GridCellData[] = entries(t.ground).map(([item, n]) => {
    const c = packingCost(g, journey, t.bag, item)
    const cannotPack = !!c.stop || c.time > g.seconds || c.energy > g.hero.stamina
    const reason = c.stop
      ? '需减载或车辆'
      : c.time > g.seconds
        ? '剩余时间不足'
        : c.energy > g.hero.stamina
          ? '体力不足'
          : undefined
    return {
      key: 'ground-' + item,
      id: item,
      qty: n,
      disabled: cannotPack,
      disabledReason: reason,
      badgeText: c.stop ? '超载' : duration(c.time),
      badgeTone: c.stop ? 'danger' : 'info',
      metaLines: [c.stop ? '状态：需减载或车辆' : `装包消耗：${duration(c.time)} · 体力 −${c.energy}`],
      usageHint: '现场搜出/掉落物资，撤离后未装包将留在原地',
      actionHint: cannotPack ? undefined : '拖入左侧背包或点击“装入”',
      draggable: !cannotPack,
      cellFooter: (
        <button
          type="button"
          className={'btn small' + (!cannotPack ? ' primary' : '')}
          disabled={cannotPack}
          aria-label={'装入' + items[item].name}
          onClick={() => send({ type: 'pack', item })}
        >
          装入
        </button>
      ),
    }
  })

  const onDropToBag = (e: DragEvent<HTMLDivElement>) => {
    const payload = e.dataTransfer.getData('text/plain')
    if (payload.startsWith('ground:')) {
      const id = payload.slice('ground:'.length) as ItemId
      if (t.ground[id]) send({ type: 'pack', item: id })
    }
  }

  const onDropToGround = (e: DragEvent<HTMLDivElement>) => {
    const payload = e.dataTransfer.getData('text/plain')
    if (payload.startsWith('bag:')) {
      const id = payload.slice('bag:'.length) as ItemId
      if (t.bag[id]) send({ type: 'drop', item: id })
    }
  }

  return (
    <Modal
      title={site.name + ' · 搜索中'}
      icon={Footprints}
      size="lg"
      className="expedition"
      eyebrow={`现在 ${timeText(g.seconds)}　健康 ${g.hero.hp}　精神 ${g.hero.mind}　体力 ${g.hero.stamina}`}
      footer={
        <>
          <button className="btn" disabled={!!blocked} onClick={() => send({ type: 'deeper' })}>
            {blocked || '继续深入'}
          </button>
          <button className="btn primary" onClick={() => send({ type: 'return' })}>
            <House size={17} />
            带回家
          </button>
        </>
      }
    >
      <div className="site-intro">
        <PlaceArt site={site} g={g} />
        <div>
          <h3 className={t.hurt ? 'bad' : 'good'}>{t.hurt ? '遭遇丧尸！' : '搜索顺利'}</h3>
          <p>{t.last}</p>
        </div>
      </div>
      <p className="hint trip-note">
        {routeNote(journeyFor(g, site, t.way))} · 已预留返程{t.focus ? ' · 定向搜寻' : ''} · 支持点击按钮或左右拖动装包/放下
      </p>

      {/* 4A-G Dual-Panel Scavenging Matrix: Left = Field Backpack, Right = Site Loot / Drops */}
      <div className="scavenge-split">
        <section className="scavenge-pane backpack-pane" aria-label="随身背包">
          <div className="scavenge-pane-head">
            <div>
              <span className="scavenge-kicker">FIELD BACKPACK // 撤离携行</span>
              <h3>
                <Backpack size={17} />
                随身背包
              </h3>
            </div>
            <small>{cargoSummary(g, journey, t.bag)}</small>
          </div>
          <div className="scavenge-cap-track" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.round((bagSize(t.bag) / Math.max(1, cap.max)) * 100))}%` }} />
          </div>
          <ItemGrid
            cells={bagCells}
            selectedKey={selectedBag ? 'bag-' + selectedBag : null}
            onSelect={(c) => setSelectedBag(c.id)}
            onDoubleClick={(c) => send({ type: 'drop', item: c.id })}
            columns="compact"
            matrixCols={5}
            matrixRows={3}
            minSlots={15}
            boardTag="EXTRACTION // 撤离携行仓"
            ariaLabel="搜索背包网格"
            emptyMessage="背包空空如也"
            draggable
            onDragStartCell={(c, e) => {
              e.dataTransfer.setData('text/plain', 'bag:' + c.id)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDropContainer={onDropToBag}
          />
        </section>

        <section className="scavenge-pane loot-pane" aria-label="现场物资与掉落">
          <div className="scavenge-pane-head">
            <div>
              <span className="scavenge-kicker">SITE LOOT // 战区残余与掉落</span>
              <h3>
                <PackageOpen size={17} />
                现场物资 / 掉落
              </h3>
            </div>
            <small>{bagSize(t.ground) ? `待搬运 ${bagSize(t.ground)} 件（撤离后留原地）` : '暂无散落物资'}</small>
          </div>
          <div className="scavenge-cap-track loot" aria-hidden="true">
            <i style={{ width: bagSize(t.ground) ? '100%' : '0%' }} />
          </div>
          <ItemGrid
            cells={groundCells}
            selectedKey={selectedGround ? 'ground-' + selectedGround : null}
            onSelect={(c) => setSelectedGround(c.id)}
            onDoubleClick={(c) => {
              if (!c.disabled) send({ type: 'pack', item: c.id })
            }}
            columns="compact"
            matrixCols={5}
            matrixRows={3}
            minSlots={15}
            boardTag="RAID ZONE // 现场残余与战利品"
            ariaLabel="现场掉落网格"
            emptyMessage="当前没有待搬运物资，可继续深入搜索。"
            draggable
            onDragStartCell={(c, e) => {
              e.dataTransfer.setData('text/plain', 'ground:' + c.id)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDropContainer={onDropToGround}
          />
        </section>
      </div>

      {blocked ? (
        <p className="hint">{blocked}，先带着现有物资回家。</p>
      ) : (
        <>
          <h3>下一处 · {t.nextRoom}</h3>
          <div className="zone-list">
            {areasFor(g, site.id).map((a) => (
              <button
                className={'btn small' + (t.area === a.key ? ' gold' : '')}
                key={a.key}
                onClick={() => send({ type: 'enter', area: a.key })}
              >
                {surveyed(g, site, a) && <Check size={12} />}
                {a.title}
              </button>
            ))}
          </div>
          <TripCost g={g} plan={plan} />
          <p className="hint">
            路上暴露只影响首轮，房间越深越难搜索。遇袭后进入回合战斗，时间到会带上已装包的物资回家。
          </p>
        </>
      )}
    </Modal>
  )
}
