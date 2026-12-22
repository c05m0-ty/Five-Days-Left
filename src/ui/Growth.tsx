import { useState } from 'react'
import {
  ArrowRight,
  Check,
  DoorClosed,
  LockKeyhole,
  Network,
  PackageCheck,
  ShieldCheck,
  Sprout,
  Utensils,
  Wallet,
  Warehouse,
} from 'lucide-react'
import { districts, nodes, nextSkill, owned, type Profile, type Skill, type Tree } from '../game/growth'
import { regions, type Region } from '../game/world'
import { Modal, Tabs } from './common'

const icons = {
  cash: Wallet,
  pantry: Utensils,
  kit: PackageCheck,
  garage: Warehouse,
  door: DoorClosed,
  garden: Sprout,
  alarm: ShieldCheck,
}
export function Jewel({ shard = false }: { shard?: boolean }) {
  return (
    <svg className="jewel" width="19" height="19" viewBox="0 0 20 20" aria-hidden="true" shapeRendering="crispEdges">
      {shard ? (
        <>
          <path fill="#3185ac" d="M3 14 7 4l9-3-1 12-7 6Z" />
          <path fill="#77e2ed" d="M3 14 7 4l9-3-6 13Z" />
          <path fill="#ccffff" d="M7 4 16 1 9 7 3 14Z" />
          <path fill="#47b6dd" d="m10 14 6-13-1 12-7 6Z" />
        </>
      ) : (
        <>
          <path fill="#bc622e" d="M1 8 5 3h10l4 5-9 11Z" />
          <path fill="#ffbc44" d="M1 8 5 3h10l4 5Z" />
          <path fill="#ff9a28" d="m5 8 5 11 5-11Z" />
          <path fill="#ffdf65" d="m5 8 5 11V8Z" />
          <path fill="#fff9bf" d="m5 8 5-5 5 5Zm-4 0 4-5v5Z" />
        </>
      )}
    </svg>
  )
}
export function Purse({ p }: { p: Profile }) {
  return (
    <span className="purse">
      <span>
        <Jewel />
        宝石 <b>{p.gems}</b>
      </span>
      <span>
        <Jewel shard />
        碎片 <b>{p.shards}</b>
      </span>
    </span>
  )
}
const skillLayout: Record<Region, (Skill | null)[]> = {
  rural: ['pantry', 'kit', 'garage', 'door', 'garden', null],
  suburb: ['pantry', 'kit', 'garage', 'door', null, 'alarm'],
  city: ['pantry', 'kit', null, 'door', null, 'alarm'],
}
export type GrowthActions = { profile: Profile; upgrade: (tree: Tree, id: Skill) => void }
export function Growth({
  profile: p,
  upgrade,
  initial,
  close,
}: GrowthActions & { initial: Region; close: () => void }) {
  const [tree, change] = useState<Tree>(initial)
  const [k, choose] = useState<Skill>('pantry')
  const [notice, say] = useState('')
  const { level, cost, reason } = nextSkill(p, tree, k)
  const chosen = nodes[k],
    Icon = icons[k]
  const max = chosen.costs.length
  const percent = (l: number) => 100 + (100 * l) / max + '%'
  const name = (t: Tree) => (t === 'common' ? '通用' : regions[t].name)
  function selectTree(t: Tree) {
    change(t)
    choose(t === 'common' ? 'cash' : 'pantry')
    say('')
  }
  function buy() {
    if (reason) return
    upgrade(tree, k)
    say(name(tree) + ' · ' + chosen.title + '已提升至 ' + (level + 1) + ' 级')
  }
  return (
    <Modal
      icon={Network}
      className="growth-modal"
      size="lg"
      title="局外成长"
      eyebrow={
        import.meta.env.MODE === 'review'
          ? '验收页的升级只在当前窗口有效，刷新即重置。'
          : '升级保存在本浏览器，只影响之后开启的新局。'
      }
      close={close}
      footer={
        <>
          <span className="unlocked-note" role="status">
            {notice}
          </span>
          <button className="btn primary" onClick={close}>
            返回开局
            <ArrowRight size={17} />
          </button>
        </>
      }
    >
      <div className="growth-top">
        <Purse p={p} />
        <span>
          已结算 {p.claimed.length} 局　通关 {p.wins} 次
        </span>
      </div>
      <Tabs<Tree>
        options={(['common', ...districts] as const).map((key) => ({ key, label: name(key) }))}
        value={tree}
        set={selectTree}
      />
      <div className="growth-layout">
        <div className="tree-board">
          {tree === 'common' ? (
            <div className="money-tree">
              <div className="tree-badge">
                <Wallet size={29} />
              </div>
              <b>应急存款</b>
              <small>所有地区的初始资金</small>
              <div>
                {nodes.cash.costs.map((n, i) => (
                  <span key={n} className={p.cash > i ? 'lit' : p.cash === i ? 'next' : ''}>
                    <b>{percent(i + 1)}</b>
                    <small>
                      {p.cash > i ? (
                        <>
                          <Check size={14} />
                          已解锁
                        </>
                      ) : (
                        <>
                          <Jewel />
                          {n}
                        </>
                      )}
                    </small>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="tree-branches">
              {skillLayout[tree].map((id, i) => {
                if (!id) return <i key={i} />
                const NodeIcon = icons[id],
                  state = nextSkill(p, tree, id)
                return (
                  <button
                    key={id}
                    aria-pressed={k === id}
                    onClick={() => {
                      choose(id)
                      say('')
                    }}
                    className={
                      (state.level ? 'lit ' : '') + (state.unmet.length ? 'locked ' : '') + (i >= 2 ? 'branch' : '')
                    }
                  >
                    <NodeIcon size={22} />
                    <span>
                      <b>{nodes[id].title}</b>
                      <small>
                        {state.unmet.length ? <LockKeyhole size={12} /> : null} {state.level} / {nodes[id].costs.length}{' '}
                        级
                      </small>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="trait-detail">
          <div className="trait-lead">
            <div className="tree-badge">
              <Icon size={23} />
            </div>
            <div>
              <small>
                {name(tree)} · {tree === 'common' ? '全地区' : '第 ' + chosen.tier + ' 层'}
              </small>
              <h3>{chosen.title}</h3>
            </div>
          </div>
          <p>{chosen.detail}</p>
          <div className="trait-effect">
            {max === 1 ? (
              <>
                <b>{level ? '已预装' : '未解锁'}</b>
                {!level && (
                  <>
                    <ArrowRight size={16} />
                    <b>开局预装</b>
                  </>
                )}
              </>
            ) : (
              <>
                <b>{percent(level)}</b>
                {level < max && (
                  <>
                    <ArrowRight size={16} />
                    <b>{percent(level + 1)}</b>
                  </>
                )}
              </>
            )}
          </div>
          {Object.entries(chosen.requires).map(([id, n]) => (
            <span className="trait-requires" key={id}>
              {owned(p, tree, id as Skill) >= n ? <Check size={15} /> : <LockKeyhole size={14} />}{' '}
              {nodes[id as Skill].title} {n} 级
            </span>
          ))}
          <div className="trait-buy">
            <small>
              {!cost ? (
                '已满级'
              ) : (
                <>
                  <Jewel shard={tree !== 'common'} />
                  本级需要 {cost} {tree === 'common' ? '颗宝石' : '枚碎片'}
                </>
              )}
            </small>
            <button className="btn primary" disabled={!!reason} onClick={buy}>
              {reason || '升级' + chosen.title}
            </button>
          </div>
        </div>
      </div>
      <p className="hint growth-rule">
        通关轻松、标准、绝境分别获 1、2、3 颗宝石，百日生还再加 1 颗。每局实际游玩每满 1 分钟得 1
        枚碎片，结算时发放。三个地区共用碎片，每棵树独立升级。
      </p>
    </Modal>
  )
}
