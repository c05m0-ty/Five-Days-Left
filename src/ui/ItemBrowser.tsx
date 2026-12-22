import { sourceRooms } from '../game/economy'
import type { Game } from '../game/state'
import type { Region } from '../game/world'
import { devices, isDevice } from '../game/devices'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Search, X } from 'lucide-react'
import { catalogPage, cleanFilter, filterRows, lookup, type Filter } from '../game/catalog'
import { categories, items, physicalUnit, planIds, projects, type Category, type ItemId } from '../game/items'
import { scenes } from '../game/events'
import { ItemIcon } from './icons'

interface BrowserProps {
  game?: Game
  ids: ItemId[]
  initialQuery?: string
  title?: ReactNode
  limit?: number
  detail?: (id: ItemId) => ReactNode
  action?: (id: ItemId) => ReactNode
  end?: (id: ItemId) => ReactNode
  owned?: (id: ItemId) => number
  guide?: boolean
  region?: Region
}
export function ItemBrowser({
  ids,
  game,
  initialQuery = '',
  title,
  limit = 10,
  detail,
  action,
  end,
  owned,
  guide,
  region,
}: BrowserProps) {
  const [filter, setFilter] = useState<Filter>({ ...cleanFilter, query: initialQuery })
  const [page, setPage] = useState(1)
  const [selected, select] = useState<ItemId | null>(null)
  const sources = useMemo(() => (game && selected ? sourceRooms(game, selected) : []), [game?.world, selected])
  const container = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => ids.map((id) => lookup[id]), [ids])
  const scoped = filter.cat ? rows.filter((row) => row.cat === filter.cat) : rows
  const subs = [...new Set(scoped.map((r) => r.sub))]
  const tags = [...new Set(scoped.flatMap((r) => r.tags))]
  const matched = filterRows(rows, filter)
  const view = catalogPage(matched, page, limit)
  function update(f: Partial<Filter>) {
    setFilter({ ...filter, ...f })
    setPage(1)
    select(null)
  }
  function goToPage(number: number) {
    setPage(number)
    select(null)
    container.current?.closest('.modal-body')?.scrollTo({ top: 0 })
    container.current?.focus({ preventScroll: true })
  }
  return (
    <div className="item-browser" ref={container} tabIndex={-1}>
      {title}
      <div className="catalog-tools">
        <div className="filter-row">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              aria-label="搜索物品"
              placeholder="搜索物品、标签或工程"
              value={filter.query}
              onChange={(e) => update({ query: e.target.value })}
            />
          </div>
          <label className="select-wrap">
            <select value={filter.sub} onChange={(e) => update({ sub: e.target.value })} aria-label="筛选子类">
              <option value="">所有子类</option>
              {subs.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
          <label className="select-wrap">
            <select value={filter.tag} onChange={(e) => update({ tag: e.target.value })} aria-label="筛选用途">
              <option value="">用途标签</option>
              {tags.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        </div>
        <div className="categories">
          <button
            aria-pressed={!filter.cat && !filter.sub && !filter.tag && !filter.query}
            onClick={() => update(cleanFilter)}
          >
            全部
          </button>
          {(Object.keys(categories) as Category[]).map((cat) => (
            <button
              key={cat}
              data-category={cat}
              disabled={!rows.some((r) => r.cat === cat)}
              aria-pressed={cat === filter.cat}
              onClick={() => update({ cat: filter.cat === cat ? '' : cat, sub: '', tag: '' })}
            >
              {categories[cat]}
            </button>
          ))}
        </div>
      </div>
      <div className="item-grid">
        {view.rows.map(({ id, cat, sub, tags }) => {
          const item = items[id]
          const plans = planIds.filter((k) => projects[k].need[id])
          return (
            <article key={id} data-category={cat} className={'item-card' + (selected === id ? ' expanded' : '')}>
              <div className="item-title">
                <button
                  className="item-name"
                  onClick={() => select(selected === id ? null : id)}
                  aria-label={'查看' + item.name + '用途'}
                  title="查看用途和相关工程"
                >
                  <ItemIcon id={id} />
                  <span>
                    {item.name}
                    {owned && owned(id) > 0 && (
                      <em>
                        {' '}
                        ×{owned(id)}
                        {physicalUnit(id)}
                      </em>
                    )}
                  </span>
                  {selected === id ? <X size={13} /> : <CircleHelp size={13} />}
                </button>
                {detail?.(id)}
              </div>
              <div className="item-spec">
                <b>{item.spec}</b>
                {item.shelf && <span>保质期 {item.shelf} 天</span>}
                {guide && !!item.price && <em>参考 ¥{item.price}</em>}
              </div>
              <p>{item.text}</p>
              {(guide || selected === id) && (
                <div className="item-additional">
                  <div className="tags">
                    <span>
                      {categories[cat]} · {sub}
                    </span>
                    {tags.map((t) => (
                      <button key={t} title={'查找' + t} onClick={() => update({ ...cleanFilter, tag: t })}>
                        {t}
                      </button>
                    ))}
                  </div>
                  {isDevice(id) && selected === id && (
                    <div className="equipment-description">
                      <p>
                        {id} · {devices[id].condition}
                      </p>
                      <p>{devices[id].combo}</p>
                      <p>
                        {devices[id].station} · {devices[id].store === 'hardware' ? '五金店' : '市场'}代售 · 参考价 ¥
                        {item.price}
                      </p>
                      {!game && <p>搜索线索　{devices[id].search}</p>}
                      {region && (
                        <p>
                          入池后 · 每日上架 {devices[id].buy[region]}% / 网购 {devices[id].buy.online}% ·
                          相关地点成功搜索 {devices[id].find[region]}%
                        </p>
                      )}
                    </div>
                  )}
                  {selected === id &&
                    game &&
                    (!game.pool.includes(id) ? (
                      <p className="hint">未入本局物资池</p>
                    ) : (
                      !!sources.length && (
                        <p className="item-locations">
                          <b>本局搜索地点</b>
                          {sources.map((x) => (
                            <span key={x.place}>
                              {x.place} · {x.titles.join('、')}
                            </span>
                          ))}
                        </p>
                      )
                    ))}
                  {!!plans.length && <p>用于{plans.map((k) => projects[k].name).join('、')}</p>}
                  {selected === id && tags.includes('事件用途') && (
                    <p>
                      关联事件　
                      {scenes
                        .filter((s) => s.options.some((o) => o.require === id || o.pay?.[id]))
                        .map((s) => s.title)
                        .join('、')}
                    </p>
                  )}
                </div>
              )}
              {(end || action) && (
                <div className="item-foot">
                  {end?.(id)}
                  {action?.(id)}
                </div>
              )}
            </article>
          )
        })}
      </div>
      {!view.rows.length && (
        <div className="empty">
          <Search size={23} />
          <b>{ids.length ? '没找到匹配的物品' : '还没有物品'}</b>
          {!!ids.length && (
            <button className="btn small" onClick={() => update(cleanFilter)}>
              清空筛选
            </button>
          )}
        </div>
      )}
      {view.total > 0 && (
        <div className="pagination">
          <span>共 {view.total} 种</span>
          <button disabled={view.current <= 1} aria-label="上一页" onClick={() => goToPage(view.current - 1)}>
            <ChevronLeft size={17} />
          </button>
          <span>
            {view.current} / {view.pages}
          </span>
          <button disabled={view.current >= view.pages} aria-label="下一页" onClick={() => goToPage(view.current + 1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </div>
  )
}
