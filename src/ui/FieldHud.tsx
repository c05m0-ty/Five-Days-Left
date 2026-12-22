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
import { type ReactNode } from 'react'
import { armorPoints, equipped, infectionRisk } from '../game/combat'
import { condition } from '../game/homestead'
import { dayText, capacity, inCrisis, maxGuard, nightThreat, rationNeed, readiness, incoming } from '../game/rules'
import { armorIds, packIds, items, weaponIds } from '../game/items'
import { findScene } from '../game/events'
import { duration } from '../game/time'
import { regions, weatherData, perks } from '../game/world'
import { readyToFinish } from '../game/campaign'
import { Modal, Portrait, cssVars, type Actions, type Panel } from './common'
import type { Game } from '../game/state'
import { RoomTabs } from './HomeScene'
import type { Room } from '../art/interior'
import { ItemIcon } from './icons'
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
  const groups = [
    { title: '防护服', slot: 'suit', ids: armorIds, Icon: Shirt },
    { title: '背包', slot: 'bag', ids: packIds, Icon: Backpack },
    { title: '武器架', slot: null, ids: weaponIds, Icon: Shield },
  ] as const
  return (
    <Modal
      title="随身装备"
      className="gear-modal"
      eyebrow={'护甲 ' + armorPoints(g) + '　·　基础携带 ' + capacity(g) + ' 格'}
      icon={Backpack}
      close={() => open(null)}
    >
      <InfectionControl {...{ g, send }} />
      {g.visit && <p className="hint">外出时可处理伤口。更换防护服、背包和备用装备请先回家。</p>}
      {groups.map(({ title, slot, ids, Icon }) => {
        const owned = ids.filter((k) => !!g.inventory[k])
        return (
          <section className="gear-type" key={title}>
            <h3>
              <Icon size={18} />
              {title}
              <small>
                {!slot ? '在搜索前选择武器' : slot === 'suit' ? '先吸收伤害，破损后才扣健康' : '等级越高，可用格越多'}
              </small>
            </h3>
            {!owned.length ? (
              <p className="hint">
                {!slot
                  ? '没有可用武器。'
                  : '尚未持有。可在' + (slot === 'bag' ? '市场' : '五金店') + '、网购或外出搜索中获取。'}
              </p>
            ) : (
              owned.map((id) => {
                const i = items[id],
                  n = condition(g, id),
                  active = slot && equipped(g, slot) === id
                return (
                  <article key={id} className={active ? 'equipped' : ''}>
                    <ItemIcon id={id} />
                    <div>
                      <b>{i.name}</b>{' '}
                      <small>
                        {i.spec}　{n}% 耐久{(g.inventory[id] || 0) > 1 ? ` · 备用 ${g.inventory[id]! - 1} 件` : ''}
                      </small>
                      <p>
                        {i.armor
                          ? '护甲 ' + armorPoints(g, id) + ' / ' + i.armor
                          : i.slots
                            ? '容量 ' + i.slots + ' 格'
                            : i.text}
                      </p>
                      <meter min={0} max={100} value={n} aria-label={i.name + '耐久度'} />
                    </div>
                    {!n && (g.inventory[id] || 0) > 1 ? (
                      <button
                        className="btn small"
                        disabled={!!g.visit}
                        onClick={() => send({ type: 'replaceGear', item: id })}
                      >
                        换备用
                      </button>
                    ) : (
                      slot && (
                        <button
                          className={'btn small' + (active ? ' gold' : '')}
                          disabled={!!g.visit || (!active && !n)}
                          onClick={() => send({ type: 'equip', slot, item: active ? null : id })}
                        >
                          {active ? '卸下' : n ? '装备' : '已损坏'}
                        </button>
                      )
                    )}
                  </article>
                )
              })
            )}
          </section>
        )
      })}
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
  value,
  help,
  percent = 100,
  color = 'var(--gold)',
  act,
  children,
}: {
  Icon: LucideIcon
  label: string
  value: ReactNode
  help: string
  percent?: number
  color?: string
  act: () => void
  children?: ReactNode
}) {
  return (
    <button className="field-chip" aria-label={label} style={cssVars({ '--chip': color })} onClick={act}>
      {children || <Icon size={20} />}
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
  const details = () => open({ kind: 'status' })
  const openPanel = (panel: Panel) => () =>
    g.visit && panel.kind !== 'gear' && panel.kind !== 'guide' ? details() : open(panel)
  const bag = equipped(g, 'bag')
  if (!right)
    return (
      <section className="field-rail left" aria-label="人物">
        <Chip
          label="人物详情"
          value={h.name}
          help={h.age + ' 岁 · ' + perks[h.perk].name + '。' + perks[h.perk].text}
          Icon={ScanEye}
          act={details}
        >
          <Portrait hero={h} />
        </Chip>
        <Chip
          label="健康"
          Icon={HeartPulse}
          value={h.hp}
          percent={h.hp}
          help={h.hp + ' / 100　' + (g.infection ? '感染待处理' : '伤口 ' + g.wounds + ' 次')}
          act={openPanel({ kind: 'gear' })}
          color="#f0846b"
        />
        <Chip
          label="体力"
          Icon={Zap}
          value={h.stamina}
          percent={(h.stamina / n.maxStamina) * 100}
          help={h.stamina + ' / ' + n.maxStamina + '　次晨膳食加成 +' + n.bonus.stamina}
          act={openPanel({ kind: 'base', tab: 'rest' })}
          color="#e5bd59"
        />
        <Chip
          label="精神"
          Icon={Brain}
          value={h.mind}
          percent={(h.mind / n.maxMind) * 100}
          help={h.mind + ' / ' + n.maxMind + '　上限由前一天进食量决定'}
          act={details}
          color="#81c4cd"
        />
        <Chip
          label="进食"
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
        Icon={Wheat}
        value={status.food}
        percent={(status.food * 100) / status.goal.food}
        help={'家中 ' + status.food + ' 份 · 在途 ' + incoming(g, 'food') + ' 份'}
        act={openPanel({ kind: 'base', tab: 'inventory', query: '食物' })}
      />
      <Chip
        label="饮水储备"
        Icon={Droplets}
        value={status.water}
        percent={(status.water * 100) / status.goal.water}
        help={'家中 ' + status.water + ' 份 · 在途 ' + incoming(g, 'water') + ' 份'}
        act={openPanel({ kind: 'base', tab: 'inventory', query: '饮水' })}
        color="#7bcfea"
      />
      <Chip
        label="住所防御"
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
          Icon={Skull}
          value={danger.low + '–' + danger.high}
          help={(danger.wave ? '尸潮预警' : '游荡尸群') + ' · 噪声 ' + g.noise + '，防线被突破将进入守家战斗。'}
          act={openPanel({ kind: 'ration' })}
          color="var(--red)"
        />
      ) : (
        <Chip
          label="备灾清单"
          Icon={ClipboardList}
          value={status.days + '天'}
          help={'现有储备约可维持 ' + status.days + ' 天。查看施工备料清单。'}
          act={openPanel({ kind: 'prepare' })}
        />
      )}
      {!post ? (
        <Chip
          label="在途订单"
          Icon={PackageOpen}
          value={g.orders.length}
          help={g.orders.length + ' 批在途，爆发时物流中断。'}
          act={openPanel({ kind: 'shop', shop: 'orders' })}
          color="#b8c7c0"
        />
      ) : (
        <Chip
          label="行动记录"
          Icon={NotebookText}
          value="日志"
          help={g.log[0]?.text || '查看日记'}
          act={openPanel({ kind: 'guide', tab: 'log' })}
        />
      )}
      <Chip
        label="生存目标"
        Icon={Flag}
        value={readyToFinish(g) ? '达成' : '目标'}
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
export function ReturnControls({ g, send }: Actions) {
  const site = g.world.sites.find((s) => s.id === g.visit?.place)!
  return (
    <div className="local-foot">
      <span>
        <DoorOpen size={16} /> {site.name}　已预留返程
      </span>
      <button className="btn small" disabled={!g.visit?.area} onClick={() => send({ type: 'enter', area: null })}>
        返回分区地图
      </button>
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
