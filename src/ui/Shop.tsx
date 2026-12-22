import { yuan } from '../game/currency'
import { devices, isDevice } from '../game/devices'
import { useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  HandCoins,
  Minus,
  PackageOpen,
  Plus,
  Route,
  Search,
  ShoppingBasket,
  ShoppingCart,
  Store,
  Timer,
  Truck,
  Wallet,
} from 'lucide-react'
import { cartTotals, orderCost, shopName, unitPrice } from '../game/economy'
import {
  categories,
  describeCart,
  entries,
  items,
  packSize,
  physicalUnit,
  retailUnit,
  type Category,
  type ItemId,
} from '../game/items'
import { timeText } from '../game/rules'
import { deliveryLabel, orderArrivalLabel } from '../game/uiHelpers'
import { PREP_DAYS } from '../game/world'
import type { Shop as ShopId } from '../game/state'
import { cash, Cost, Modal, Tabs, type Actions } from './common'
import { ItemGrid, type GridCellData } from './ItemGrid'
import { PlanPreview } from './Journey'
import { journeyFor, routeNote, type Way } from '../game/navigation'
import type { Carts } from '../game/preparations'

type Channel = ShopId | 'orders'
export type { Carts }

type ShopProps = Actions & {
  initial: Channel
  query?: string
  carts: Carts
  setCarts: (c: Carts) => void
  initialWay?: Way
  initialBasket?: boolean
  delivery: Partial<Record<ShopId, boolean>>
  setDelivery: (prefs: Partial<Record<ShopId, boolean>>) => void
}

export function Shop({
  g,
  open,
  send,
  initial,
  initialWay,
  initialBasket,
  query,
  carts,
  setCarts,
  delivery,
  setDelivery,
}: ShopProps) {
  const [current, setCurrent] = useState(initial)
  const [basket, setBasket] = useState(
    !!initialBasket && initial !== 'orders' && !!entries(carts[initial] || {}).length
  )
  const [bargain, setBargain] = useState(false)
  const [warned, setWarned] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [ways, setWays] = useState<Partial<Record<ShopId, Way>>>(() => (initialWay ? { [initial]: initialWay } : {}))
  const [search, setSearch] = useState(query || '')
  const [cat, setCat] = useState<Category | 'all'>('all')
  const [selectedId, setSelectedId] = useState<ItemId | null>(null)

  const shop = current === 'orders' ? 'online' : current
  const online = shop === 'online'
  const orders = current === 'orders'
  const store = g.shops[shop]
  const cart = carts[shop] || {}
  const bill = cartTotals(g, shop, cart)
  const site = g.world.sites.find((s) => s.id === shop)
  const way = ways[shop]
  const freight = !!delivery[shop] && !online
  const setFreight = (enabled: boolean) => setDelivery({ ...delivery, [shop]: enabled })
  const cost = orderCost(g, shop, cart, way, freight)
  const total = yuan(bill.price + cost.fee)

  const offers = useMemo(
    () =>
      store.offers
        .slice()
        .sort(
          (a, b) =>
            Number(a.wait + g.day >= PREP_DAYS) - Number(b.wait + g.day >= PREP_DAYS) ||
            Number(b.sale) - Number(a.sale)
        ),
    [store.offers, g.day]
  )

  const get = (id: ItemId) => offers.find((o) => o.id === id)!

  const availableCats = useMemo(() => {
    const set = new Set<Category>()
    offers.forEach((o) => set.add(items[o.id].cat))
    return (Object.keys(categories) as Category[]).filter((c) => set.has(c))
  }, [offers])

  const filteredOffers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return offers.filter((o) => {
      const it = items[o.id]
      if (cat !== 'all' && it.cat !== cat) return false
      if (!q) return true
      return (
        it.name.toLowerCase().includes(q) ||
        it.text.toLowerCase().includes(q) ||
        categories[it.cat].toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q)
      )
    })
  }, [offers, cat, search])

  function change(id: ItemId, delta: number) {
    const next = Math.min(get(id).count, Math.max(0, (cart[id] || 0) + delta))
    setCarts({ ...carts, [shop]: { ...cart, [id]: next } })
    setWarned(false)
  }

  function swap(key: Channel) {
    if (g.visit && key !== g.visit.place) return
    setCurrent(key)
    setPlanning(false)
    setBasket(false)
    setBargain(false)
    setWarned(false)
    setCat('all')
    setSearch('')
    setSelectedId(null)
  }

  function buy() {
    if (site && !online && !g.visit) {
      send({ type: 'arrive', place: site.id, way })
      return
    }
    if (bill.late && !warned) {
      setWarned(true)
      setBasket(true)
      return
    }
    send({ type: 'checkout', shop, cart, way, freight })
    setFreight(false)
    setCarts({ ...carts, [shop]: {} })
    setBasket(false)
    setWarned(false)
  }

  const disabled =
    !!cost.stop ||
    (!bill.count && (!site || !!g.visit)) ||
    total > g.money ||
    g.seconds < cost.time ||
    g.hero.stamina < cost.energy

  const buyText = cost.stop
    ? '调整运输'
    : g.seconds < cost.time
      ? '时间不足'
      : g.hero.stamina < cost.energy
        ? '体力不足'
        : total > g.money
          ? '资金不足'
          : bill.late && warned
            ? '仍要下单'
            : online
              ? '提交订单'
              : g.visit
                ? '付款入库'
                : '前往门店'

  function counter(id: ItemId) {
    const n = cart[id] || 0
    const o = get(id)
    return (
      <div className={'qty' + (n ? ' chosen' : '')}>
        <button type="button" aria-label={'减少' + items[id].name} onClick={() => change(id, -1)} disabled={!n}>
          <Minus size={14} />
        </button>
        <span>{n}</span>
        <button
          type="button"
          aria-label={'添加' + items[id].name}
          onClick={() => change(id, 1)}
          disabled={n >= o.count}
        >
          <Plus size={14} />
        </button>
      </div>
    )
  }

  function negotiate(bold: boolean) {
    send({ type: 'haggle', shop, bold })
    setBargain(false)
  }

  const shopCells: GridCellData[] = filteredOffers.map((offer) => {
    const id = offer.id
    const deliv = online ? deliveryLabel(g.day, offer.wait) : null
    const price = unitPrice(g, shop, id)
    const soldOut = offer.count <= 0
    return {
      key: id,
      id,
      priceText: cash(price),
      qtyText: soldOut ? '售罄' : `存${offer.count}${retailUnit(id)}`,
      disabled: soldOut,
      disabledReason: soldOut ? '该商品已售罄' : undefined,
      badgeText: online ? deliv!.text : offer.sale ? '特价' : '现货',
      badgeTone: online ? (deliv!.lost ? 'danger' : 'good') : offer.sale ? 'warn' : 'info',
      subBadgeText: online && offer.sale ? '特价' : null,
      subBadgeTone: 'warn',
      warningBanner: online && deliv?.lost ? '爆发后到达，会遗失且不退款，请谨慎下单' : null,
      metaLines: [
        soldOut ? '库存：已售罄' : `库存：${offer.count} ${retailUnit(id)}`,
        online ? `配送：${deliv!.text}` : '配送：柜台现货自提',
        ...(isDevice(id) && devices[id].load ? [`载重：占 ${devices[id].load} 大件位`] : []),
      ],
      usageHint: packSize(id) > 1 ? `每${retailUnit(id)}含 ${packSize(id)}${physicalUnit(id)}` : '单击选中 · 下方增减数量',
      actionHint: cart[id] ? `购物车已选 ${cart[id]}` : undefined,
      cellFooter: counter(id),
    }
  })

  return (
    <Modal
      size="lg"
      className="shop-modal"
      title={orders ? '包裹追踪' : '采购物资'}
      icon={orders ? Truck : ShoppingBasket}
      close={() => open(null)}
      eyebrow={
        <span className="shop-status">
          <Timer size={14} />
          {timeText(g.seconds)}
          <Wallet size={14} />
          {cash(g.money)}
          <span>体力 {g.hero.stamina}</span>
        </span>
      }
      footer={
        orders ? (
          <button className="btn primary" onClick={() => swap('online')}>
            <ShoppingCart size={17} />
            继续网购
          </button>
        ) : (
          <div className="checkout">
            {(basket || warned) && bill.count > 0 && (
              <div className="basket">
                {entries(cart).map(([id, n]) => {
                  const deliv = online ? deliveryLabel(g.day, get(id).wait) : null
                  return (
                    <div className="basket-row" key={id}>
                      <b>
                        {items[id].name}{' '}
                        <small>
                          {n}
                          {retailUnit(id)}
                          {packSize(id) > 1 ? ' · ' + n * packSize(id) + physicalUnit(id) : ''}
                        </small>
                      </b>
                      <span>{cash(unitPrice(g, shop, id) * n)}</span>
                      <em className={deliv?.lost ? 'delivery-lost' : 'delivery-tag'}>
                        {online ? deliv!.text : '现货'}
                      </em>
                      {counter(id)}
                    </div>
                  )
                })}
              </div>
            )}
            {bill.late > 0 && (
              <p className="bad delivery-lost">
                有 {bill.late} 件商品将在爆发后到达，会遗失且不退款。{warned && '请重新核对。'}
              </p>
            )}
            {!online && bill.count > 0 && (
              <div className="freight-choice">
                <span className={cost.stop ? 'bad' : 'hint'}>
                  {cost.message}
                  {cost.stop ? '。' + cost.stop : ''}
                </span>
                <button className="btn small" aria-pressed={freight} onClick={() => setFreight(!freight)}>
                  {freight ? '自己搬运' : '加急货运 +¥' + orderCost(g, shop, cart, way, true).fee}
                </button>
              </div>
            )}
            <div className="checkout-bar">
              <button className="basket-toggle" onClick={() => setBasket(!basket)} disabled={!bill.count}>
                <ShoppingCart size={20} />
                <span>{bill.count} 件</span>
                {basket ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
              </button>
              <div className="bill">
                <b>{cash(total)}</b>
                {bill.saved > 0 && <small>已省 {cash(bill.saved)}</small>}
              </div>
              <Cost time={cost.time} energy={cost.energy} />
              <button className="btn primary" disabled={disabled} onClick={buy}>
                {buyText}
              </button>
            </div>
          </div>
        )
      }
    >
      {g.visit ? (
        <h3 className="counter-title">
          {site?.name} · 柜台现购　<small>往返已付，仅另计搬运</small>
        </h3>
      ) : (
        <Tabs<Channel>
          value={current}
          set={swap}
          options={[
            {
              key: 'online',
              label: (
                <>
                  <ShoppingCart size={15} />
                  网上商城
                </>
              ),
            },
            ...(['market', 'hardware', 'hospital'] as const).map((id) => ({ key: id, label: shopName(g, id) })),
            {
              key: 'orders',
              label: (
                <>
                  <Truck size={15} />
                  在途 {g.orders.length}
                </>
              ),
            },
          ]}
        />
      )}
      {orders ? (
        <div className="order-list">
          {!g.orders.length && (
            <div className="empty">
              <PackageOpen size={34} />
              <b>没有在途包裹</b>
              <p>到货物资会自动收入家中仓库。</p>
            </div>
          )}
          {g.orders.map((o, i) => {
            const deliv = orderArrivalLabel(o.arrival)
            return (
              <article className="order-card" key={i}>
                <Truck size={22} />
                <div>
                  <b className={deliv.lost ? 'delivery-lost' : 'gold'}>{deliv.text}</b>
                  <p>{describeCart(o.goods)}</p>
                </div>
                <strong>{cash(o.paid)}</strong>
              </article>
            )
          })}
          <p className="hint">所有未在爆发前送达的快递都会遗失。已付款的订单无法取消。</p>
        </div>
      ) : (
        <>
          <div className="store-note">
            {online ? (
              <>
                <Truck size={19} />
                <span>
                  网购价格较低，按商品分批配送。<b>爆发当天及以后到达的包裹会遗失。</b>
                </span>
              </>
            ) : (
              <>
                <Store size={19} />
                <span>
                  {g.visit ? '同一趟的自提货物合计载量。' : '可先选好购物车，到店后在柜台议价和付款。'}
                  {g.hero.perk === 'sales' && <b>店员专享九折。</b>}
                </span>
                {!g.visit ? null : store.haggled ? (
                  <span className="gold">
                    <Check size={15} />
                    {store.discount ? '已减价 ' + store.discount + '%' : '议价失败'}
                  </span>
                ) : (
                  <button className="btn gold small" onClick={() => setBargain(!bargain)}>
                    <HandCoins size={16} />
                    {bargain ? '收起' : '讨价还价'}
                  </button>
                )}
              </>
            )}
          </div>
          {site && !g.visit && (
            <div className="store-route">
              <button aria-expanded={planning} onClick={() => setPlanning(!planning)}>
                <Route size={16} />
                <span>{routeNote(journeyFor(g, site, way))}</span>
                <b>{planning ? '收起路线' : '选择路线'}</b>
                {planning ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {planning && <PlanPreview g={g} site={site} way={way} set={(w) => setWays({ ...ways, [shop]: w })} />}
            </div>
          )}
          {bargain && !store.haggled && (
            <div className="bargain">
              <p>每家店每天只谈一次，谈成后本店所有商品今日降价。</p>
              <button className="btn" disabled={g.seconds < 25 || g.hero.stamina < 3} onClick={() => negotiate(false)}>
                稳妥谈价　减 7% <Cost time={25} energy={3} />
              </button>
              <button className="btn" disabled={g.seconds < 50 || g.hero.stamina < 3} onClick={() => negotiate(true)}>
                大胆压价　66% 减 18% <Cost time={50} energy={3} />
              </button>
            </div>
          )}

          <div className="catalog-tools">
            <div className="filter-row">
              <label className="search-box">
                <Search size={16} />
                <input
                  type="search"
                  placeholder="搜索商品名称、分类或用途…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            </div>
            <div className="categories">
              <button type="button" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
                全部 ({offers.length})
              </button>
              {availableCats.map((c) => (
                <button
                  type="button"
                  key={c}
                  data-category={c}
                  aria-pressed={cat === c}
                  onClick={() => setCat(c)}
                >
                  {categories[c]}
                </button>
              ))}
            </div>
          </div>

          <ItemGrid
            key={shop}
            cells={shopCells}
            selectedKey={selectedId}
            onSelect={(c) => setSelectedId(c.id)}
            columns="shop"
            matrixCols={8}
            matrixRows={3}
            minSlots={16}
            boardTag={online ? 'SUPPLY // 网上商城配给矩阵' : `COUNTER // ${shopName(g, shop)}现货矩阵`}
            ariaLabel={online ? '网上商城货架' : shopName(g, shop) + '货架'}
            emptyMessage="当前筛选条件下没有商品。"
          />
        </>
      )}
    </Modal>
  )
}
