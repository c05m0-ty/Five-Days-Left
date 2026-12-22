import { yuan } from '../game/currency'
import { devices, isDevice } from '../game/devices'
import { useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  HandCoins,
  Minus,
  PackageCheck,
  PackageOpen,
  Plus,
  ShoppingBasket,
  ShoppingCart,
  Store,
  Timer,
  Truck,
  Wallet,
} from 'lucide-react'
import { cartTotals, orderCost, shopName, unitPrice } from '../game/economy'
import { entries, items, describeCart, packSize, physicalUnit, retailUnit, type ItemId } from '../game/items'
import { timeText, dayText } from '../game/rules'
import { PREP_DAYS } from '../game/world'
import type { Shop as ShopId } from '../game/state'
import { cash, Cost, Modal, Tabs, type Actions } from './common'
import { ItemBrowser } from './ItemBrowser'
import { PlanPreview } from './Journey'
import { journeyFor, routeNote, type Way } from '../game/navigation'
import { Route } from 'lucide-react'

type Channel = ShopId | 'orders'
import type { Carts } from '../game/preparations'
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
  const shop = current === 'orders' ? 'online' : current
  const online = shop === 'online',
    orders = current === 'orders'
  const store = g.shops[shop],
    cart = carts[shop] || {}
  const bill = cartTotals(g, shop, cart)
  const site = g.world.sites.find((s) => s.id === shop)
  const way = ways[shop]
  const freight = !!delivery[shop] && !online
  const setFreight = (enabled: boolean) => setDelivery({ ...delivery, [shop]: enabled })
  const cost = orderCost(g, shop, cart, way, freight)
  const total = yuan(bill.price + cost.fee)
  const offers = store.offers
    .slice()
    .sort(
      (a, b) =>
        Number(a.wait + g.day >= PREP_DAYS) - Number(b.wait + g.day >= PREP_DAYS) || Number(b.sale) - Number(a.sale)
    )
  const get = (id: ItemId) => offers.find((o) => o.id === id)!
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
    const n = cart[id] || 0,
      o = get(id)
    return (
      <div className={'qty' + (n ? ' chosen' : '')}>
        <button aria-label={'减少' + items[id].name} onClick={() => change(id, -1)} disabled={!n}>
          <Minus size={15} />
        </button>
        <span>{n}</span>
        <button aria-label={'添加' + items[id].name} onClick={() => change(id, 1)} disabled={n >= o.count}>
          <Plus size={15} />
        </button>
      </div>
    )
  }
  function negotiate(bold: boolean) {
    send({ type: 'haggle', shop, bold })
    setBargain(false)
  }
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
                {entries(cart).map(([id, n]) => (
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
                    <em className={get(id).wait + g.day >= PREP_DAYS ? 'bad' : ''}>
                      {online ? get(id).wait + ' 天到货' : '现货'}
                    </em>
                    {counter(id)}
                  </div>
                ))}
              </div>
            )}
            {bill.late > 0 && (
              <p className="bad">
                有 {bill.late} 件商品来不及送达，爆发时会遗失且不退款。{warned && '请重新核对。'}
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
            const late = o.arrival >= PREP_DAYS
            return (
              <article className="order-card" key={i}>
                <Truck size={22} />
                <div>
                  <b className={late ? 'bad' : 'gold'}>{late ? '爆发前无法送达' : dayText(o.arrival) + '送达'}</b>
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
          <ItemBrowser
            game={g}
            region={g.config.region}
            ids={offers.map((o) => o.id)}
            key={shop}
            limit={8}
            initialQuery={shop === initial ? query : ''}
            detail={(id) => (
              <strong className="price">
                {get(id).sale && <em>特价</em>}
                {cash(unitPrice(g, shop, id))}
              </strong>
            )}
            end={(id) => {
              const offer = get(id)
              return (
                <div className="offer-meta">
                  {isDevice(id) && !!devices[id].load && <span>占 {devices[id].load} 大件位</span>}
                  <span>{offer.count ? '库存 ' + offer.count + retailUnit(id) : '售罄'}</span>
                  {online ? (
                    <span className={offer.wait + g.day >= PREP_DAYS ? 'bad' : 'good'}>
                      <Truck size={14} />
                      {offer.wait} 天{offer.wait + g.day >= PREP_DAYS ? ' · 超期' : '到'}
                    </span>
                  ) : (
                    <span>
                      <PackageCheck size={13} />
                      现货
                    </span>
                  )}
                </div>
              )
            }}
            action={counter}
          />
        </>
      )}
    </Modal>
  )
}
