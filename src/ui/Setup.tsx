import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ChevronsRight,
  CirclePlay,
  Dices,
  FlaskConical,
  MapPin,
  Network,
  Package,
  Play,
  Signal,
  SignalHigh,
  SignalLow,
  Skull,
  Sprout,
  Truck,
  Wallet,
} from 'lucide-react'
import {
  candidates,
  difficulties,
  regions,
  startingCash,
  type Config,
  type Difficulty,
  type Region,
} from '../game/world'
import { freshSeed } from '../game/random'
import { districts, snapshot, startingKit, type Profile } from '../game/growth'
import { describeBag, entries, items, projects, units } from '../game/items'
import { dayText } from '../game/rules'
import type { Game } from '../game/state'
import { cash, HeroCard, type Open } from './common'
import { ItemIcon, PixelIcon } from './icons'
import { Purse } from './Growth'

interface SetupProps {
  config: Config
  setConfig: (c: Config) => void
  profile: Profile
  open: Open
  start: () => void
  saved: Game | null
  resume: () => void
}
export const regionImage = (key: Region) => ({
  backgroundPosition: districts.indexOf(key) * 50 + '% 54%',
})
export function GrowthLink({ profile, open }: { profile: Profile; open: Open }) {
  return (
    <button className="growth-link" onClick={() => open({ kind: 'growth' })} aria-label="局外成长">
      <Network size={18} />
      <b>局外成长</b>
      <Purse p={profile} />
    </button>
  )
}
export function Setup({ config: c, setConfig: set, profile, open, start, saved, resume }: SetupProps) {
  const [phase, step] = useState<1 | 2>(1)
  const [number, edit] = useState(String(c.seed))
  const [batch, setBatch] = useState(c.heroSeed)
  const people = useMemo(() => candidates(batch), [batch])
  const [list, expand] = useState(false)
  const valid = /^\d{1,6}$/.test(number)
  const region = regions[c.region]
  const kit = useMemo(() => startingKit(c, snapshot(profile, c.region)), [c, profile])
  function next() {
    if (!valid) return
    set({ ...c, seed: Number(number) })
    step(2)
    window.scrollTo(0, 0)
  }
  function reroll() {
    const seed = freshSeed()
    setBatch(seed)
    set({ ...c, heroSeed: seed })
  }
  return (
    <main className="launch">
      <div className="launch-shell">
        <div className="launch-top">
          <div>
            <h2>{phase === 1 ? '选择生存地区' : '选择幸存者'}</h2>
            <p>
              {phase === 1
                ? '我回到了丧尸危机爆发前的第五天。这一次，我一定要活下去。'
                : region.place +
                  ' · ' +
                  difficulties[c.difficulty].name +
                  '难度　/　' +
                  (c.region === 'city' ? '血清计划' : '自给自足') +
                  '或百日生还'}
            </p>
          </div>
          {phase === 1 ? (
            <div className="launch-steps">
              <span className="current">
                <b>01</b> 地区
              </span>
              <i />
              <span>
                <b>02</b> 人物
              </span>
              <i />
              <span>
                <b>03</b> 开局
              </span>
            </div>
          ) : (
            <button className="btn reroll" onClick={reroll}>
              <Dices size={17} />
              换一批
            </button>
          )}
        </div>
        {phase === 1 ? (
          <div className="choice-grid regions-grid" key="regions">
            {districts.map((key, i) => {
              const reg = regions[key],
                selected = key === c.region
              const EndIcon = key === 'city' ? FlaskConical : Sprout
              return (
                <button
                  key={key}
                  className={'region-choice place-' + key}
                  aria-pressed={selected}
                  aria-label={reg.name}
                  onClick={() => set({ ...c, region: key })}
                >
                  <span className="district-art" style={regionImage(key)}>
                    <span className="district-code">
                      <MapPin size={14} />
                      {reg.place}
                    </span>
                    <span className="district-type">{reg.name}</span>
                  </span>
                  <span className="district-meta">
                    <span className="district-summary">{reg.supply}</span>
                    <span>
                      <Skull size={16} />
                      丧尸{reg.danger}
                      <span className="danger-dots">
                        {districts.map((d, j) => (
                          <i key={d} className={j <= i ? 'lit' : ''} />
                        ))}
                      </span>
                    </span>
                    <span>
                      <Truck size={16} />
                      网购 {reg.freight.join('–')} 天{' '}
                      <em>
                        <Wallet size={15} />
                        {cash(Math.round(startingCash({ ...c, region: key }) * (1 + profile.cash / 4)))}
                      </em>
                    </span>
                    <span className="ending-line">
                      <EndIcon size={15} />
                      {key === 'city' ? '血清计划' : '自给自足'}
                      <small>或百日生还</small>
                    </span>
                  </span>
                  {selected && (
                    <span className="picked-corner">
                      <Check size={17} strokeWidth={3.4} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        ) : (
          <div className="choice-grid people-grid" key={'heroes' + batch}>
            {people.map(({ seed, hero }) => (
              <button
                key={seed}
                type="button"
                className="person-choice"
                aria-pressed={c.heroSeed === seed}
                aria-label={'选择' + hero.name}
                onClick={() => set({ ...c, heroSeed: seed })}
              >
                <HeroCard hero={hero} />
                {c.heroSeed === seed && (
                  <span className="picked-corner">
                    <Check size={17} strokeWidth={3.4} />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {phase === 1 ? (
          <div className="launch-options">
            <div className="difficulty-line">
              <h3>游戏难度</h3>
              <div role="group" aria-label="游戏难度">
                {(Object.keys(difficulties) as Difficulty[]).map((key, i) => {
                  const Meter = [SignalLow, SignalHigh, Signal][i]
                  return (
                    <button
                      aria-pressed={c.difficulty === key}
                      key={key}
                      onClick={() => set({ ...c, difficulty: key })}
                    >
                      <Meter size={18} />
                      {difficulties[key].name}
                    </button>
                  )
                })}
              </div>
              <p>{difficulties[c.difficulty].tip}</p>
            </div>
            <div className="seed-choose">
              <label htmlFor="seed">地图编号</label>
              <div>
                <i>#</i>
                <input
                  id="seed"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  aria-invalid={!valid}
                  value={number}
                  onChange={(e) => edit(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      next()
                    }
                  }}
                />
                <button
                  className="icon-btn"
                  aria-label="随机地图编号"
                  title="更换随机地图编号"
                  onClick={() => edit(String(freshSeed()))}
                >
                  <Dices size={18} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="launch-kit">
            <div>
              <h3>
                <Package size={18} />
                开局清单
              </h3>
              <span>
                <Wallet size={17} />
                {cash(kit.money)}
              </span>
              <span>
                <PixelIcon name="food" size={17} />
                食物 {units(kit.inventory, 'food')} 份
              </span>
              <span>
                <PixelIcon name="water" size={17} />
                饮水 {units(kit.inventory, 'water')} 份
              </span>
              <span>
                <PixelIcon name="shield" size={17} />
                防御 {kit.guard}
              </span>
              <button className="quiet" onClick={() => expand(!list)} aria-expanded={list}>
                {list ? '收起清单' : '全部物资'}
                <ChevronRight size={16} />
              </button>
            </div>
            <p>
              已有设施　
              {[...(kit.garage ? ['车库'] : []), ...kit.built.map((plan) => projects[plan].name)].join('、') ||
                '普通住宅，尚未加固'}
            </p>
            {list && (
              <div className="kit-items" aria-label={describeBag(kit.inventory)}>
                {entries(kit.inventory).map(([id, n]) => (
                  <span key={id}>
                    <ItemIcon id={id} />
                    {items[id].name} ×{n}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="launch-bottom">
          {phase === 2 ? (
            <button
              className="btn"
              onClick={() => {
                step(1)
                window.scrollTo(0, 0)
              }}
            >
              <ArrowLeft size={17} />
              返回地区
            </button>
          ) : saved ? (
            <button className="resume-game" onClick={resume}>
              <CirclePlay size={25} />
              <span>
                <b>继续生存</b>
                <small>
                  {saved.hero.name}　·　{regions[saved.config.region].place}　·　{dayText(saved.day)}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          ) : (
            <span className="launch-note">
              <i />
              备灾 5 天　·　每天 20 分钟　·　可随时暂停
            </span>
          )}
          <div className="launch-forward">
            <p>
              {phase === 2
                ? '地图 #' + c.seed + '　锁定后生成街区'
                : !valid
                  ? '请输入 1 至 6 位数字'
                  : saved
                    ? '锁定新人物前，旧存档会保留。'
                    : '同地区与编号可复现地图'}
            </p>
            {phase === 1 ? (
              <button className="major-btn" disabled={!valid} onClick={next}>
                下一步 · 选择人物
                <ChevronsRight className="chevrons" size={20} />
              </button>
            ) : (
              <button className="major-btn" onClick={() => (saved ? open({ kind: 'newGame' }) : start())}>
                <Play size={17} fill="currentColor" />
                锁定并开始生存
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
