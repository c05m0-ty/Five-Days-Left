import { useState } from 'react'
import {
  BookOpenText,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  Package,
  Shield,
  ShoppingCart,
  Skull,
  Timer,
  Soup,
  Swords,
} from 'lucide-react'
import { allItems, items } from '../game/items'
import { dayText } from '../game/rules'
import { regions } from '../game/world'
import { cash, Modal, Tabs, type Open } from './common'
import { ItemBrowser } from './ItemBrowser'
import type { Game } from '../game/state'

type GuideTab = 'play' | 'items' | 'log'
export function Guide({ g, open, initial }: { g: Game | null; open: Open; initial?: GuideTab }) {
  const [tab, setTab] = useState<GuideTab>(initial || 'play')
  const [complete, setComplete] = useState(!g)
  return (
    <Modal
      size="lg"
      title="生存手册"
      icon={BookOpenText}
      close={() => open(null)}
      className="guide-modal"
      eyebrow={g ? '查阅时暂停计时　·　地图 ' + g.config.seed : '末日前五天　·　试玩版'}
    >
      <Tabs<GuideTab>
        options={[
          {
            key: 'play',
            label: (
              <>
                <CircleHelp size={16} />
                玩法
              </>
            ),
          },
          {
            key: 'items',
            label: (
              <>
                <Package size={16} />
                物品图鉴
              </>
            ),
          },
          ...(g
            ? [
                {
                  key: 'log' as const,
                  label: (
                    <>
                      <ClipboardList size={16} />
                      行动记录
                    </>
                  ),
                },
              ]
            : []),
        ]}
        value={tab}
        set={setTab}
      />
      {tab === 'play' && (
        <div className="guide-text">
          <section className="goal-strip">
            <CalendarDays size={27} />
            <div>
              <h3>五天倒计时，百日求生</h3>
              <p>
                我独自回到了丧尸危机爆发前。先用五天时间备灾，守过五十夜后，乡村和郊区可达成自给自足，城区可完成血清剧情。所有地区都可以坚守百夜等候救援。健康或精神归零、感染后尸变都会结束本局。
              </p>
            </div>
          </section>
          <div className="guide-grid">
            <section>
              <h3>
                <ShoppingCart size={19} />
                从家里开始
              </h3>
              <p>
                点地面或用 WASD
                移动，点房间名切换。客厅电脑可网购，厨房的冰箱和食品架显示库存，卧室的工作台可施工。点眼睛隐藏或显示交互标记。
              </p>
              <p>
                先在「居家休整」翻找，再看「备灾清单」。灾前有正常餐饮，夜里不用消耗储备。点图标看详情，悬停可快速查看属性。
              </p>
              <p>
                网购按到货日分批送达，爆发当天及以后的包裹会遗失。线下先选路，到店再点柜台谈价、付款。价格按包装计算，买一盒铁钉可得
                50 枚。
              </p>
            </section>
            <section>
              <h3>
                <Shield size={19} />
                踩点、打工与建造
              </h3>
              <p>
                按 M
                打开街区地图，点地标比较路线，在路线图上指定途经点。出发一次扣除往返耗时和体力，现场操作另外计算。小学只在周末开放。
              </p>
              <p>
                抵达后进入分区。踩过点的区域，灾后搜索遇袭率降低 12
                个百分点，首轮多搜一件。前往卸货仓等岗位可接班，每天最多两班，每个地点限一班。熟悉后有机会拿到更多报酬和当地赠品。
              </p>
              <p>
                「房屋加固」里按分支逐步施工。本局缺少指定材料时配方会列出替代品。点场景中的耐久条查看工程。受袭时外层路障和院墙先受损，修缮从内向外恢复，耐久归零的设施会停用。
              </p>
            </section>
            <section>
              <h3>
                <Soup size={19} />
                口粮与保质期
              </h3>
              <p>
                进食和体力分开记录。白天吃过的份量计入全天。灾后入夜时可自动搭配，或清空后按 0.1
                份选餐，先选食物再看饮水需求。压缩饼干会增加耗水。
              </p>
              <p>
                临期品优先使用，开封余量单独保存。看每份对应的次晨加成。低于正常食量会降低次日体力和精神上限，恢复足量饮食后可回升。
              </p>
              <p>在设施管理中勘查水源，给菜园浇水、补种，给净水站更换滤芯。夜里会先计入当日产出，再扣除所选配给。</p>
            </section>
            <section>
              <h3>
                <Skull size={19} />
                灾后外出与突发事件
              </h3>
              <p>
                在出门前穿好防护服，选好背包。到达分区后点「搜索这里」，本区的陈设和提示能帮助判断物资种类。沿途暴露影响首轮，继续深入会增加风险。
              </p>
              <p>
                只有装进背包的东西才会带回家。遇袭后击退的敌人会把物资掉在地上，离开前记得拾取。每过七夜，附近会开放新的搜索空间。
              </p>
              <p>红色提醒出现后仍能行动。点击查看时停表，选项本身不耗时。可暂时关闭，入夜前要亲自处理完。</p>
            </section>
            <section>
              <h3>
                <Swords size={19} />
                守夜与战斗
              </h3>
              <p>
                第 3
                夜及整十夜有尸潮。噪声会招来更多丧尸。冲击突破防线时在门口迎战。观察对手的下次攻击，适时防守恢复体力，或用蓄力攻击反击。武器耗尽耐久后只能空手应战。
              </p>
              <p>
                护甲先承伤，健康受损可能造成感染。随身装备中可查看倒计时并使用两种剧情道具。时间耗尽或未处理就入夜，会按受伤次数、当前体力和处置进度判定尸变。这是虚构游戏规则。
              </p>
            </section>
            <section>
              <h3>
                <Timer size={19} />
                时间与存档
              </h3>
              <p>
                每天 06:00 至 22:00。正常速度下现实 1 秒等于游戏 48 秒，一整天共 20
                分钟。行程、谈价、打工、施工等会推进时钟。也可提前结束今天。
              </p>
              <p>
                商店和仓库中照常计时，手册、晚餐、战斗和事件选择中暂停。进度保存在当前浏览器。切换标签页自动暂停，开新局会结算并替换旧档。
              </p>
              <p>
                空格暂停或继续，1–6 打开快捷行动，H 打开手册，Esc 返回。街区地图放大后可按住拖动。设置里可选 1×、2×、4×
                速度。
              </p>
            </section>
          </div>
          <div className="guide-regions">
            {Object.values(regions).map((r) => (
              <section key={r.name}>
                <b>{r.name}</b>
                <p>
                  {r.supply}，丧尸{r.danger}。快递 {r.freight.join('–')} 天。
                </p>
              </section>
            ))}
          </div>
        </div>
      )}
      {tab === 'items' && (
        <ItemBrowser
          key={String(complete)}
          ids={complete || !g ? allItems : g.pool}
          region={g?.config.region}
          game={g || undefined}
          guide
          limit={8}
          title={
            g && (
              <div className="pool-filter">
                <button aria-pressed={!complete} onClick={() => setComplete(false)}>
                  本局物资 · {g.pool.length}
                </button>
                <button aria-pressed={complete} onClick={() => setComplete(true)}>
                  全部图鉴 · {allItems.length}
                </button>
                <small>入池代表本局有机会出现，点击物品名查看来源。</small>
              </div>
            )
          }
          detail={(id) => (
            <span className="hint">
              {g && !g.pool.includes(id) ? '本局未入池' : items[id].rare ? '剧情专属' : '参考 ' + cash(items[id].price)}
            </span>
          )}
        />
      )}
      {tab === 'log' && g && (
        <div className="full-log">
          {g.log.map((l, i) => (
            <p key={i}>
              <b>{dayText(l.day)}</b>
              <span className={l.tone}>{l.text}</span>
            </p>
          ))}
        </div>
      )}
    </Modal>
  )
}
