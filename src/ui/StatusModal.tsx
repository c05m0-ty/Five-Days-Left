import { useState } from 'react'
import { BedDouble, Brain, HeartPulse, ScanEye, Zap } from 'lucide-react'
import { entries, items, type ItemId } from '../game/items'
import { itemHealth } from '../game/rules'
import { Status } from './Dashboard'
import { InfectionControl } from './FieldHud'
import { Modal, Tabs, type Actions } from './common'
import { ItemIcon } from './icons'

export type StatusFocus = 'overview' | 'hp' | 'stamina' | 'mind'

export function StatusModal({
  g,
  open,
  send,
  initial = 'overview',
}: Actions & { initial?: StatusFocus }) {
  const [focus, setFocus] = useState<StatusFocus>(initial)
  const h = g.hero
  const n = g.nutrition

  const ownedIds = entries(g.inventory)
    .filter(([, count]) => count > 0)
    .map(([id]) => id)

  const hpItems = ownedIds.filter(
    (id) => items[id].hp || id === 'alcohol' || id === 'antibiotics'
  )
  const staminaItems = ownedIds.filter((id) => items[id].stamina || items[id].food)
  const mindItems = ownedIds.filter((id) => items[id].mind)

  const titles: Record<StatusFocus, string> = {
    overview: '人物与住所',
    hp: '健康与治疗',
    stamina: '体力与补给',
    mind: '精神与调节',
  }

  const renderUsableList = (list: ItemId[], kind: 'hp' | 'stamina' | 'mind') => {
    if (!list.length) {
      return (
        <p className="hint">
          {kind === 'hp'
            ? '仓库暂无可用药品。可在药店/医院、网购或外出搜索中获取绷带、急救包与退烧药。'
            : kind === 'stamina'
              ? '仓库暂无可即时补充体力的食物。可通过小憩或采购干粮恢复体力。'
              : '仓库暂无可恢复精神的物品。可通过小憩、阅读或收集日用娱乐品恢复精神。'}
        </p>
      )
    }

    return (
      <div className="status-item-list">
        {list.map((id) => {
          const item = items[id]
          const count = g.inventory[id] || 0
          const isInfectionMed = id === 'alcohol' || id === 'antibiotics'
          const disabled = isInfectionMed
            ? !g.infection || (id === 'alcohol' ? g.infection.clean : g.infection.treated)
            : kind === 'hp'
              ? h.hp >= 100
              : kind === 'stamina'
                ? !item.food && h.stamina >= n.maxStamina
                : h.mind >= n.maxMind
          const effectLabel = isInfectionMed
            ? g.infection
              ? '用于处理伤口感染'
              : '仅在感染时可用'
            : kind === 'hp'
              ? `恢复健康 +${itemHealth(g, id)}`
              : kind === 'stamina'
                ? [item.stamina && `体力 +${item.stamina}`, item.food && `饱腹 +${item.food}`]
                    .filter(Boolean)
                    .join(' · ')
                : `恢复精神 +${item.mind}`
          return (
            <div className="status-item-row" key={id}>
              <ItemIcon id={id} />
              <div>
                <b>
                  {item.name} ×{count}
                </b>
                <small>{effectLabel}</small>
              </div>
              <button
                type="button"
                className="btn small"
                disabled={disabled}
                aria-label={'使用' + item.name}
                onClick={() => send({ type: 'use', item: id })}
              >
                {isInfectionMed ? '处置' : kind === 'hp' ? '治疗' : item.food ? '即食' : '使用'}
              </button>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <Modal
      title={titles[focus]}
      size="sm"
      className="status-modal"
      icon={focus === 'hp' ? HeartPulse : focus === 'stamina' ? Zap : focus === 'mind' ? Brain : ScanEye}
      close={() => open(null)}
    >
      <div className="status-tabs-bar">
        <Tabs<StatusFocus>
          value={focus}
          set={setFocus}
          options={[
            { key: 'overview', label: '总览' },
            { key: 'hp', label: `健康 ${h.hp}` },
            { key: 'stamina', label: `体力 ${h.stamina}` },
            { key: 'mind', label: `精神 ${h.mind}` },
          ]}
        />
      </div>

      {focus === 'overview' && <Status g={g} open={open} />}

      {focus === 'hp' && (
        <div className="status-focus-body">
          <div className="status-hero-banner">
            <div className="status-hero-top">
              <b>
                <HeartPulse size={18} color="#f0846b" />
                当前健康
              </b>
              <strong>{h.hp} / 100</strong>
            </div>
            <div className="meter" style={{ '--bar': '#eb7163' } as React.CSSProperties}>
              <i style={{ width: h.hp + '%' }} />
            </div>
            <p>
              健康归零将导致生存失败。战斗受伤会扣减健康并可能引发感染；保持充足睡眠、防具保护与药品储备可降低风险。
            </p>
          </div>
          <InfectionControl g={g} send={send} />
          <h4>可用药品与治疗物资</h4>
          {renderUsableList(hpItems, 'hp')}
        </div>
      )}

      {focus === 'stamina' && (
        <div className="status-focus-body">
          <div className="status-hero-banner">
            <div className="status-hero-top">
              <b>
                <Zap size={18} color="#e5bd59" />
                当前体力
              </b>
              <strong>
                {h.stamina} / {n.maxStamina}
              </strong>
            </div>
            <div className="meter" style={{ '--bar': '#efbc49' } as React.CSSProperties}>
              <i style={{ width: Math.min(100, (h.stamina / Math.max(1, n.maxStamina)) * 100) + '%' }} />
            </div>
            <p>
              外出、搬运、施工与搜索均需消耗体力。次日体力上限受前一日饮食营养影响（当前上限 {n.maxStamina}
              ，次晨膳食加成 +{n.bonus.stamina}）。
            </p>
            {!g.visit && (
              <div className="row wrap">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => open({ kind: 'base', tab: 'rest' })}
                >
                  <BedDouble size={15} />
                  去小憩恢复
                </button>
              </div>
            )}
          </div>
          <h4>恢复体力的食物与补给</h4>
          {renderUsableList(staminaItems, 'stamina')}
        </div>
      )}

      {focus === 'mind' && (
        <div className="status-focus-body">
          <div className="status-hero-banner">
            <div className="status-hero-top">
              <b>
                <Brain size={18} color="#81c4cd" />
                当前精神
              </b>
              <strong>
                {h.mind} / {n.maxMind}
              </strong>
            </div>
            <div className="meter" style={{ '--bar': '#75b9e1' } as React.CSSProperties}>
              <i style={{ width: Math.min(100, (h.mind / Math.max(1, n.maxMind)) * 100) + '%' }} />
            </div>
            <p>
              精神状态影响夜间守家稳定性与突发事件表现。长期高压、缺食少水或恶劣环境会降低精神，上限由前一日进食量决定（当前上限{' '}
              {n.maxMind}）。
            </p>
            {!g.visit && (
              <div className="row wrap">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => open({ kind: 'base', tab: 'rest' })}
                >
                  <BedDouble size={15} />
                  居家休整
                </button>
              </div>
            )}
          </div>
          <h4>恢复精神的物品</h4>
          {renderUsableList(mindItems, 'mind')}
        </div>
      )}
    </Modal>
  )
}
