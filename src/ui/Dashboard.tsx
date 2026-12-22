import { weekday } from '../game/time'
import { GrowthLink } from './Setup'
import type { Profile } from '../game/growth'
import { routeName, readyToFinish } from '../game/campaign'
import {
  BriefcaseBusiness,
  Wrench,
  ArrowRight,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronRight,
  CirclePause,
  Clock3,
  CookingPot,
  Flag,
  Hammer,
  House,
  MapPinned,
  Moon,
  Settings,
  ShoppingCart,
  Skull,
  Store,
  Timer,
  Truck,
  Volume2,
  VolumeX,
  Wallet,
  Warehouse,
} from 'lucide-react'
import { difficulties, startingCash, PREP_DAYS, PREP_TIME, RESCUE_NIGHTS, type Config } from '../game/world'
import { inCrisis, maxGuard, nightThreat, readiness, timeLimit, timeText, incoming } from '../game/rules'
import type { Game } from '../game/state'
import type { Preferences } from '../game/storage'
import { Mark, PixelIcon } from './icons'
import { cash, HeroCard, Section, type Open } from './common'

interface TopProps {
  leave?: () => void
  profile: Profile
  config: Config
  game: Game | null
  options: Preferences
  setOptions: (p: Preferences) => void
  open: Open
  paused: boolean
}
export function Header({ leave, profile, config, game: g, options, setOptions, open, paused }: TopProps) {
  const crisis = g && inCrisis(g),
    seconds = g ? g.seconds : PREP_TIME
  return (
    <header className="topbar">
      {leave ? (
        <button className="brand return-index" onClick={leave} aria-label="返回选段">
          <Mark />
          <div>
            <h1>
              快速<span>验收</span>
            </h1>
            <small>‹ 返回选段</small>
          </div>
        </button>
      ) : (
        <div className="brand">
          <Mark />
          <div>
            <h1>
              末日前<span>五天</span>
            </h1>
            <small>FIVE DAYS LEFT</small>
          </div>
        </div>
      )}
      {g ? (
        <div className="hud-row">
          <div className={'hud day-hud' + (crisis ? ' red' : '')}>
            {crisis ? <Skull /> : <CalendarDays />}
            <div>
              <span>{crisis ? '灾后生存' : '距离爆发'}</span>
              <strong>
                {crisis ? String(g.day - PREP_DAYS + 1).padStart(2, '0') : '0' + (PREP_DAYS - (g?.day || 0))}
                <em>天</em>
              </strong>
            </div>
          </div>
          <div className={'hud clock-hud' + (seconds < 60 ? ' red' : '')}>
            <Timer />
            <div>
              <span>
                {paused ? '已暂停' : weekday(g.day) + ' · 时刻'}
                {g && options.speed > 1 && <i>×{options.speed}</i>}
              </span>
              <strong title={timeText(seconds, true) + '　22:00 入夜'}>{timeText(seconds)}</strong>
            </div>
            {g && (
              <div className="time-line">
                <i style={{ width: (seconds / timeLimit(g)) * 100 + '%' }} />
              </div>
            )}
          </div>
          <div className="hud money-hud">
            {crisis ? <Flag /> : <Wallet />}
            <div>
              <span>{crisis ? '距救援还需' : g ? '可用资金' : '初始资金'}</span>
              <strong>
                {crisis ? (
                  <>
                    {RESCUE_NIGHTS - g.stats.nights}
                    <em>夜</em>
                  </>
                ) : (
                  cash(g ? g.money : startingCash(config))
                )}
              </strong>
            </div>
          </div>
        </div>
      ) : (
        <GrowthLink profile={profile} open={open} />
      )}
      <div className="top-actions">
        {g && (
          <button
            className="pause-btn"
            aria-label="暂停游戏"
            title="暂停游戏 (空格)"
            onClick={() => open({ kind: 'pause' })}
          >
            <CirclePause size={23} />
          </button>
        )}
        <button
          className="handbook-btn"
          onClick={() => open({ kind: 'guide' })}
          title="生存手册 (H)"
          aria-label="生存手册"
        >
          <BookOpenText size={19} />
          <span>生存手册</span>
        </button>
        <button
          className="icon-btn volume-btn"
          onClick={() => setOptions({ ...options, sound: !options.sound })}
          aria-label={options.sound ? '关闭音效' : '打开音效'}
          title={options.sound ? '关闭音效' : '打开音效'}
        >
          {options.sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
        <button className="icon-btn" onClick={() => open({ kind: 'settings' })} aria-label="设置" title="设置">
          <Settings size={20} />
        </button>
      </div>
    </header>
  )
}

export function Status({ g, open }: { g: Game; open: Open }) {
  const crisis = inCrisis(g)
  const status = readiness(g)
  const def = nightThreat(g)
  const goal = status.goal
  const rows = [
    { name: '食物', icon: 'food', n: status.food, max: goal.food, inbound: incoming(g, 'food'), unit: '份' },
    { name: '饮水', icon: 'water', n: status.water, max: goal.water, inbound: incoming(g, 'water'), unit: '份' },
    { name: '防御', icon: 'shield', n: g.guard, max: crisis ? maxGuard(g) : goal.guard, inbound: 0, unit: '点' },
  ] as const
  return (
    <aside className="side play-side">
      <div className="side-content">
        <div className="live-title">
          <span className={'live-dot' + (crisis ? ' alarm' : '')} />
          {crisis ? '危机求生' : '备灾阶段'}
          <span>{difficulties[g.config.difficulty].name}难度</span>
        </div>
        <HeroCard hero={g.hero} nutrition={g.nutrition} />
        <div className="stock-section">
          {g.visit && <p className="hint">当前在外。回家后可整理仓库、处理订单及建造。</p>}
          <Section
            title="家中储备"
            right={
              g.visit ? (
                <button className="quiet" onClick={() => open({ kind: 'gear' })}>
                  随身装备
                  <ChevronRight size={15} />
                </button>
              ) : (
                <button className="quiet" onClick={() => open({ kind: 'base', tab: 'inventory' })}>
                  查看物资
                  <ChevronRight size={15} />
                </button>
              )
            }
          />
          <div className="stock-rows">
            {rows.map((row) => (
              <button
                key={row.name}
                className="stock-row"
                disabled={!!g.visit}
                onClick={() => open({ kind: 'base', tab: row.icon === 'shield' ? 'build' : 'inventory' })}
              >
                <PixelIcon name={row.icon} />
                {row.name}
                <b>
                  {row.n}
                  <small> {row.unit}</small>
                </b>
                <span className={'stock-target' + (row.n >= row.max ? ' met' : '')}>
                  {row.inbound > 0 ? (
                    `在途 +${row.inbound}`
                  ) : row.n >= row.max && !crisis ? (
                    <>
                      <Check size={13} />
                      达标
                    </>
                  ) : crisis && row.icon === 'shield' ? (
                    '上限 ' + row.max
                  ) : (
                    '建议 ' + row.max
                  )}
                </span>
              </button>
            ))}
          </div>
          {g.visit ? (
            <p className="hint">
              备粮约 {status.days} 天　·　今日吃了 {g.nutrition.today.food} 份，喝了 {g.nutrition.today.water} 份。
            </p>
          ) : !crisis ? (
            <div className="supplies-note">
              <Clock3 size={15} />
              口粮 <b>{status.days}</b> 天
              <button onClick={() => open({ kind: 'prepare' })}>
                备灾清单
                <ChevronRight size={14} />
              </button>
              <button onClick={() => open({ kind: 'shop', shop: 'orders' })}>
                <Truck size={15} />
                在途 {g.orders.length}
              </button>
            </div>
          ) : (
            <button className="threat-note" onClick={() => open({ kind: 'ration' })}>
              <Skull size={16} />
              {def.wave ? '尸潮' : '今晚冲击'} {def.low}–{def.high} <span>噪声 {g.noise}</span>
              <ChevronRight size={15} />
            </button>
          )}
        </div>
        {!g.visit && (
          <button
            className={'goal-link' + (readyToFinish(g) ? ' achieved' : '')}
            onClick={() => open({ kind: 'goals' })}
          >
            <Flag size={16} />
            生存目标 <span>{readyToFinish(g) ? '完成结局' : routeName(g)}</span>
            <ChevronRight size={15} />
          </button>
        )}
        <div className="log-section">
          <Section
            title="行动记录"
            right={
              <button className="quiet" onClick={() => open({ kind: 'guide', tab: 'log' })}>
                全部
                <ChevronRight size={15} />
              </button>
            }
          />
          <ul>
            {g.log.slice(0, 4).map((l, i) => (
              <li className={l.tone} key={i}>
                <i />
                {l.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {!g.visit && (
        <div className="side-bottom">
          <button className={'major-btn' + (crisis ? ' danger' : '')} onClick={() => open({ kind: 'closeDay' })}>
            <Moon size={21} />
            {crisis ? '进入夜晚' : '结束今天'}
            <ArrowRight className="chevrons" size={21} />
          </button>
        </div>
      )}
    </aside>
  )
}

export function Dock({ g, open }: { g: Game; open: Open }) {
  const crisis = inCrisis(g)
  const commands = [
    crisis
      ? { title: '外出搜索', icon: MapPinned, click: () => open({ kind: 'sites' }) }
      : { title: '网上购物', icon: ShoppingCart, click: () => open({ kind: 'shop', shop: 'online' }) },
    crisis
      ? { title: '口粮配给', icon: CookingPot, click: () => open({ kind: 'ration' }) }
      : { title: '线下采购', icon: Store, click: () => open({ kind: 'place', place: 'market' }) },
    { title: '物资仓库', icon: Warehouse, click: () => open({ kind: 'base', tab: 'inventory' }) },
    { title: '房屋加固', icon: Hammer, click: () => open({ kind: 'base', tab: 'build' }) },
    { title: '居家休整', icon: House, click: () => open({ kind: 'base', tab: 'rest' }) },
    crisis
      ? { title: '设施管理', icon: Wrench, click: () => open({ kind: 'base', tab: 'workshop' }) }
      : { title: '打零工', icon: BriefcaseBusiness, click: () => open({ kind: 'jobs' }) },
  ]
  return (
    <nav aria-label="快速行动" className="dock">
      {commands.map(({ title, icon: Icon, click }, i) => (
        <button key={title} aria-label={title} aria-keyshortcuts={String(i + 1)} onClick={click} data-hotkey={i + 1}>
          <kbd>{i + 1}</kbd>
          <Icon size={20} strokeWidth={2} />
          <span>{title}</span>
          {!crisis && !i && g.orders.length > 0 && <i className="order-dot" />}
        </button>
      ))}
    </nav>
  )
}
