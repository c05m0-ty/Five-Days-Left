import { useState } from 'react'
import { Check, Droplets, Minus, Plus, Utensils } from 'lucide-react'
import { items, tenths } from '../game/items'
import { bonusLabel } from '../game/pantry'
import { type Selection, type Course, mealPlan } from '../game/nutrition'
import type { Game } from '../game/state'
import { ItemIcon } from './icons'

export function Dinner({
  g,
  meal,
  choose,
  manual,
}: {
  g: Game
  meal: ReturnType<typeof mealPlan>
  choose: (s: Selection | undefined) => void
  manual: boolean
}) {
  const [kind, switchTo] = useState<'food' | 'water'>('food')
  const rows = meal.rows.filter((r) => r.kind === kind)
  const t = g.nutrition.today
  const left = kind === 'food' ? meal.missingFood : meal.missingWater
  const change = (id: Course, qty: number) => choose({ ...meal.selected, [id]: Math.max(0, tenths(qty)) })
  return (
    <div className="dinner">
      <div className="meal-select-title">
        <h3>{manual ? '手动选餐' : '临期优先'}</h3>
        <button className="quiet" onClick={() => choose(undefined)}>
          自动搭配
        </button>
        <button className="quiet" onClick={() => choose({})}>
          清空选择
        </button>
      </div>
      <div className="dinner-tools">
        {(['food', 'water'] as const).map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => switchTo(k)}>
            {k === 'food' ? <Utensils size={17} /> : <Droplets size={17} />} {k === 'food' ? '食物' : '饮水'}{' '}
            <b>
              {meal.totals[k]} / {meal.need[k]}
            </b>{' '}
            份{meal.totals[k] >= meal.need[k] && <Check size={15} />}
          </button>
        ))}
      </div>
      <div className="dinner-rows">
        {!rows.length && <p className="hint">没有可供选择的{kind === 'food' ? '食物' : '饮水'}。</p>}
        {rows.map((row) => {
          const n = meal.selected[row.id] || 0
          const item = row.item && items[row.item],
            buff = item?.bonus
          const add = Math.max(0, tenths(Math.min(left, row.amount - n)))
          return (
            <article key={row.id} data-course={row.id} className={n ? 'dished' : ''}>
              {row.item ? (
                <ItemIcon id={row.item} size={19} />
              ) : kind === 'food' ? (
                <Utensils size={20} />
              ) : (
                <Droplets size={20} />
              )}
              <div>
                <b>{row.name}</b>
                <small>
                  余 {row.amount} 份{row.open > 0 ? ' · 已开封' : ''}
                  {row.life ? ' · ' + row.life + ' 天' : ''}
                </small>
                {buff && (
                  <small>
                    {bonusLabel[buff.attribute]} +{buff.points}/份
                    {item.thirst ? ' · 额外耗水 ' + item.thirst + '/份' : ''}
                  </small>
                )}
              </div>
              <div className="portion-input">
                <button disabled={n <= 0} aria-label={'减少' + row.name} onClick={() => change(row.id, n - 0.1)}>
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  aria-label={row.name + '份数'}
                  value={n}
                  step={0.1}
                  min={0}
                  max={tenths(add + n)}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => change(row.id, Math.min(n + add, Number(e.target.value) || 0))}
                />
                <button disabled={!add} aria-label={'增加' + row.name} onClick={() => change(row.id, n + 0.1)}>
                  <Plus size={14} />
                </button>
                <button className="portion-max" disabled={!add && !n} onClick={() => change(row.id, add ? n + add : 0)}>
                  {add ? '补足' : '移除'}
                </button>
              </div>
            </article>
          )
        })}
      </div>
      <p className="hint">
        白天已吃 {t.food} 份、喝 {t.water} 份。{meal.thirst > 0 && '干粮另需水 ' + meal.thirst + ' 份。'}每次调整 0.1
        份，开封剩余可留存。
      </p>
      <div className="meal-bonus">
        <div>
          <b>次晨加成</b> <span>体力 +{meal.bonus.stamina}</span>
          <span>精神 +{meal.bonus.mind}</span>
          <span>健康 +{meal.bonus.hp}</span>
        </div>
        <div className={meal.maxStamina < 100 ? 'bad' : ''}>
          <b>次日上限</b>
          <span>体力 {meal.maxStamina}</span>
          <span>精神 {meal.maxMind}</span>
          {meal.maxMind < 100 && <span>进食不足</span>}
        </div>
      </div>
    </div>
  )
}
