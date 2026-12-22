import { duration } from '../game/time'
import { ClipboardCheck, Droplets, Hammer, ShieldCheck, ShoppingBasket, Sprout } from 'lucide-react'
import { addMaterials, prepare, type Carts } from '../game/preparations'
import { shopName } from '../game/economy'
import { bagSize, describeBag, projects } from '../game/items'
import { cash, Modal, type Actions } from './common'

export function Preparation({ g, open, carts, setCarts }: Actions & { carts: Carts; setCarts: (c: Carts) => void }) {
  const { groups, baskets, unavailable } = prepare(g, carts)
  return (
    <Modal
      title="备灾清单"
      size="md"
      className="prepare"
      icon={ClipboardCheck}
      close={() => open(null)}
      eyebrow={'可用 ' + cash(g.money) + '　·　查看时暂停计时'}
      footer={
        <>
          <button className="btn" onClick={() => open({ kind: 'base', tab: 'workshop' })}>
            设施管理
          </button>
          <button className="btn primary" onClick={() => open({ kind: 'base', tab: 'build' })}>
            <Hammer size={17} />
            房屋加固
          </button>
        </>
      }
    >
      <p className="copy">
        为长期生存准备的基础方案。缺口已扣除库存、能按时送达的订单和两家店的购物车。也可以靠搜索和其他设备补齐。
      </p>
      {groups.map(({ line, missing, wait, reserved, time }, i) => {
        const Icon = [Droplets, Sprout, ShieldCheck][i]
        const cost = bagSize(missing)
        return (
          <section key={line.title}>
            <h3>
              <Icon size={17} />
              {line.title}
              <span className={cost ? 'gold' : 'good'}>
                {cost
                  ? '缺 ' + cost + ' 件'
                  : bagSize(reserved)
                    ? '待结账'
                    : bagSize(wait)
                      ? '等到货'
                      : line.plans.length
                        ? '材料齐备'
                        : '已就绪'}
              </span>
            </h3>
            {time > 0 && (
              <b>
                {line.plans.map((id) => projects[id].name).join('、')}　·　施工 {duration(time)}
              </b>
            )}
            <p>{line.detail}</p>
            {cost > 0 && <p className="gold">待购　{describeBag(missing)}</p>}
            {!!bagSize(wait) && <p>在途　{describeBag(wait)}</p>}
            {!!bagSize(reserved) && <p>购物车　{describeBag(reserved)}</p>}
          </section>
        )
      })}
      <p className="hint">
        下方按钮仅按缺口把今天有货的材料加入购物车。前往店铺后计时恢复，价格未含货运费，付款前可以调整数量。食物、包装饮水和武器需另选。
      </p>
      {!!bagSize(unavailable) && <p className="gold">两家店暂缺　{describeBag(unavailable)}</p>}
      <div className="supply-actions">
        {baskets.map(({ shop, add, price }) => {
          const qty = bagSize(add)
          return (
            <button
              key={shop}
              className="btn small"
              onClick={() => {
                setCarts(addMaterials(g, carts, shop))
                open({ kind: 'shop', shop, basket: true })
              }}
            >
              <ShoppingBasket size={16} />
              {shopName(g, shop)}
              {qty ? ' · 加入 ' + qty + ' 件 / ' + cash(price) : ' · 查看'}
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
