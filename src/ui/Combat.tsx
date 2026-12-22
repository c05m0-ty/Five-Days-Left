import { useEffect } from 'react'
import { Bandage, BicepsFlexed, Footprints, Shield, Skull, Swords, Zap } from 'lucide-react'
import { armorPoints, damageRange, equipped, infected, intent, type Command } from '../game/combat'
import { condition } from '../game/homestead'
import { items } from '../game/items'
import { Actor } from './Actor'
import { Modal, type Actions } from './common'
import { tone } from '../audio'

function Gauge({ name, hp, max }: { name: string; hp: number; max: number }) {
  return (
    <div className="combat-gauge">
      <div>
        <strong>{name}</strong>
        <span>
          {hp} / {max}
        </span>
      </div>
      <i>
        <em style={{ width: (hp / max) * 100 + '%' }} />
      </i>
    </div>
  )
}
export function Combat({ g, send, open }: Actions) {
  const b = g.battle!,
    foe = infected[b.enemy],
    h = g.hero,
    armor = equipped(g, 'suit'),
    points = armorPoints(g)
  const home = b.place === 'home'
  const location = g.world.sites.find((s) => s.id === b.place)?.name
  const shield = (g.inventory.shield ? 5 : 0) + (g.inventory.helmet ? 3 : 0)
  const expected = Math.max(1, intent(b) - shield)
  useEffect(() => {
    tone(b.last === 'guard' ? 'block' : 'combat')
  }, [b.round, b.last])
  const commands: { id: Command; label: string; cost: string; Icon: typeof Shield; blocked?: boolean }[] = [
    { id: 'strike', label: '快速攻击', cost: damageRange(g).join('–') + ' 伤害', Icon: Swords },
    {
      id: 'heavy',
      label: '蓄力攻击',
      cost: damageRange(g, true).join('–') + ' 伤害 · −8 体力',
      Icon: BicepsFlexed,
      blocked: h.stamina < 8,
    },
    { id: 'guard', label: '架势防守', cost: '承伤 ' + Math.floor(expected * 0.25) + ' · +6 体力', Icon: Shield },
    {
      id: 'bandage',
      label: '包扎',
      cost: '剩余 ' + (g.inventory.bandage || 0) + ' 卷',
      Icon: Bandage,
      blocked: !g.inventory.bandage || h.hp === 100,
    },
    {
      id: 'flee',
      label: '撤回家中',
      cost: home ? '守家无法撤离' : foe.escape + '% 成功',
      Icon: Footprints,
      blocked: home,
    },
  ]
  return (
    <Modal
      title={home ? '守住家门' : '遭遇感染者'}
      className="combat-modal"
      size="lg"
      icon={Swords}
      eyebrow={location + '　/　回合 ' + String(b.round).padStart(2, '0') + '　/　时钟暂停'}
    >
      <div className="combat-field">
        <div className="combat-sky" />
        <div className="combat-road" />
        <div className="combat-stats human">
          <Gauge name={h.name} hp={h.hp} max={100} />
          <div>
            <Shield size={15} />
            护甲 {points} · {armor ? items[armor].name : '无护具'}
            {shield > 0 ? ' · 减伤 ' + shield : ''}
          </div>
          <div>
            <Zap size={14} />
            体力 {h.stamina} / {g.nutrition.maxStamina}
          </div>
        </div>
        <div className="combat-stats enemy">
          <Gauge name={foe.name} hp={b.hp} max={foe.hp} />
          <div>
            <Skull size={15} />
            防护 {foe.armor} · 破甲后感染率 {foe.risk}%
          </div>
          <div>意图 · 下击承伤 {expected}</div>
        </div>
        <div key={b.round} className={'combatants ' + (b.last || 'idle')}>
          <div className="fighter survivor">
            <Actor g={g} />
          </div>
          <div className="fighter zombie">
            <Actor g={g} foe={b.enemy} />
          </div>
        </div>
        <div className="weapon-band">
          <Swords size={15} />
          {b.weapon ? items[b.weapon].name + ' · 耐久 ' + condition(g, b.weapon) + '%' : '徒手'}
        </div>
        {g.infection && <div className="combat-infected">已感染 · 战后处置</div>}
      </div>
      <div className="combat-lower">
        <div className="turn-lines" role="log" aria-live="polite">
          {b.lines.slice(-3).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
        <div className="enemy-hint">
          <b>观察</b>　{foe.hint}
          <p>
            可能掉落　
            {foe.drops
              .filter((id) => g.pool.includes(id))
              .map((id) => items[id].name)
              .join('、')}
          </p>
        </div>
      </div>
      <div className="battle-options">
        {commands.map(({ id, label, Icon, blocked, cost }) => (
          <button key={id} aria-label={label} disabled={blocked} onClick={() => send({ type: 'turn', command: id })}>
            <Icon size={20} />
            <b>{label}</b>
            <small>{cost}</small>
          </button>
        ))}
      </div>
      <div className="battle-legend">
        <span>先扣护甲，溢出伤害扣健康。防守可恢复体力。</span>
        <button className="quiet" onClick={() => open({ kind: 'pause' })}>
          暂停与存档
        </button>
      </div>
    </Modal>
  )
}
