import type { Item } from './items'

// Playable serving equivalents. The effect after sleeping is distinct from the quick-use effect.
// Prices are CNY per retail package. Storage lives are game days at room temperature.
export type Bonus = 'stamina' | 'hp' | 'mind'
export const bonusLabel = { stamina: '体力', hp: '健康', mind: '精神' }
function provision(cat: 'food' | 'water') {
  return (
    name: string,
    spec: string,
    price: number,
    amount: number,
    shelf: number,
    weight: number,
    stamina: number,
    mind: number,
    attribute: Bonus,
    points: number,
    thirst = 0
  ): Item => ({
    name,
    spec,
    cat,
    price,
    [cat]: amount,
    shelf,
    weight,
    stamina,
    mind,
    thirst,
    bonus: { attribute, points },
    text:
      (cat === 'food' ? '食物 ' : '饮水 ') +
      amount +
      ' 份 · 即用体力 +' +
      stamina +
      (mind ? '、精神 +' + mind : '') +
      ' · 次晨' +
      bonusLabel[attribute] +
      ' +' +
      points +
      '/份' +
      (thirst ? ' · 每份另需水 ' + thirst + ' 份' : ''),
  })
}
const eat = provision('food'),
  drink = provision('water')
export const pantry = {
  bread: eat('全麦面包', '200g/袋', 7, 0.8, 5, 92, 10, 0, 'stamina', 3),
  cookies: eat('压缩饼干', '250g/包', 9, 1.8, 730, 67, 16, 0, 'stamina', 5, 0.3),
  noodles: eat('方便面', '110g/袋', 3, 0.8, 180, 95, 15, 3, 'mind', 3, 0.2),
  beef: eat('红烧牛肉罐头', '340g/罐', 26, 1.2, 1095, 38, 24, 5, 'hp', 4, 0.1),
  beans: eat('茄汁黄豆罐头', '425g/罐', 8, 0.7, 730, 63, 18, 1, 'hp', 2),
  rice: eat('袋装大米', '1kg/袋', 7, 5.4, 365, 98, 30, 0, 'stamina', 4),
  cereal: eat('即食燕麦', '600g/袋', 16, 3.4, 360, 62, 21, 0, 'hp', 2, 0.1),
  jerky: eat('风干牛肉', '100g/袋', 29, 0.5, 180, 29, 25, 4, 'stamina', 7, 0.3),
  nuts: eat('混合坚果', '180g/罐', 22, 1.6, 270, 48, 20, 5, 'hp', 3),
  chocolate: eat('黑巧克力', '80g/板', 13, 0.7, 365, 52, 12, 9, 'mind', 7),
  potato: eat('土豆', '2kg/袋', 7, 2.3, 12, 89, 28, 0, 'stamina', 3),
  apple: eat('红富士苹果', '500g/袋', 6, 0.4, 6, 85, 10, 4, 'mind', 5),
  fish: eat('沙丁鱼罐头', '227g/罐', 12, 0.7, 730, 57, 22, 4, 'hp', 4),
  biscuit: eat('能量棒', '60g/根', 7, 0.4, 365, 43, 25, 0, 'stamina', 8),
  bun: eat('白馒头', '100g×4/袋', 5, 1.4, 3, 96, 13, 1, 'stamina', 3),
  flour: eat('小麦粉', '1kg/袋', 6, 5.2, 270, 80, 23, 0, 'stamina', 4, 0.1),
  corn: eat('真空甜玉米', '220g×2/袋', 8, 0.6, 180, 61, 13, 2, 'mind', 4),
  vermicelli: eat('挂面', '500g/包', 5, 2.6, 365, 87, 18, 1, 'stamina', 4, 0.2),
  porridge: eat('八宝粥', '360g/罐', 5, 0.4, 730, 72, 9, 4, 'hp', 4),
  crackers: eat('苏打饼干', '180g/包', 6, 1.3, 300, 77, 14, 1, 'stamina', 4, 0.3),
  ham: eat('火腿肠', '60g/根', 2, 0.2, 150, 93, 7, 2, 'mind', 4, 0.2),
  lunchMeat: eat('午餐肉罐头', '340g/罐', 15, 1.5, 1095, 59, 19, 3, 'stamina', 5, 0.2),
  tuna: eat('金枪鱼罐头', '185g/罐', 16, 0.5, 1095, 32, 15, 2, 'hp', 5),
  egg: eat('卤鸡蛋', '50g×4/袋', 8, 0.5, 120, 68, 12, 1, 'hp', 5, 0.1),
  tofu: eat('五香豆干', '120g/袋', 5, 0.4, 180, 78, 11, 2, 'hp', 3, 0.2),
  peanut: eat('炒花生', '250g/袋', 9, 2.1, 180, 70, 22, 1, 'stamina', 5, 0.2),
  raisins: eat('葡萄干', '200g/袋', 12, 0.9, 360, 55, 16, 4, 'mind', 5),
  banana: eat('香蕉', '500g/把', 4, 0.5, 4, 83, 11, 4, 'mind', 5),
  pear: eat('雪梨', '500g/袋', 4, 0.4, 8, 81, 8, 4, 'hp', 4),
  orange: eat('蜜橘', '500g/袋', 5, 0.3, 10, 74, 8, 5, 'mind', 6),
  pickle: eat('榨菜', '80g/袋', 2, 0.1, 360, 88, 5, 2, 'mind', 6, 0.5),
  peach: eat('黄桃罐头', '425g/罐', 10, 0.4, 730, 47, 11, 6, 'mind', 7),
  selfRice: eat('方便米饭', '280g/盒', 15, 0.9, 270, 41, 24, 5, 'stamina', 6),
  milk: drink('常温纯牛奶', '250mL/盒', 3, 0.2, 180, 85, 14, 4, 'hp', 5),
  bottle: drink('瓶装矿泉水', '550mL/瓶', 2, 0.5, 540, 100, 7, 0, 'stamina', 2),
  jug: drink('桶装纯净水', '5L/桶', 10, 5, 365, 90, 20, 0, 'stamina', 2),
  carton: drink('整箱饮用水', '500mL×12/箱', 17, 6, 365, 63, 28, 0, 'stamina', 2),
  soda: drink('橘子汽水', '500mL/瓶', 3, 0.4, 270, 73, 10, 8, 'mind', 8),
  sport: drink('运动饮料', '600mL/瓶', 5, 0.6, 365, 64, 23, 1, 'stamina', 7),
  tea: drink('无糖乌龙茶', '500mL/瓶', 5, 0.5, 270, 72, 12, 5, 'mind', 5),
  spring: drink('山泉水', '1.5L/瓶', 4, 1.5, 540, 91, 14, 0, 'stamina', 2),
  pouch: drink('袋装饮用水', '10L/袋', 16, 10, 180, 37, 26, 0, 'stamina', 2),
  sparkling: drink('无糖气泡水', '480mL/瓶', 5, 0.5, 270, 52, 10, 6, 'mind', 6),
  cola: drink('可乐', '330mL/罐', 3, 0.3, 365, 80, 11, 7, 'mind', 7),
  coconut: drink('椰子水', '330mL/盒', 7, 0.3, 365, 31, 14, 3, 'stamina', 6),
  soy: drink('原味豆奶', '250mL/盒', 3, 0.2, 180, 77, 11, 3, 'hp', 4),
  yogurt: drink('酸奶', '200g/杯', 4, 0.2, 3, 49, 13, 5, 'hp', 7),
  freshMilk: drink('鲜牛奶', '500mL/瓶', 8, 0.4, 4, 53, 16, 4, 'hp', 6),
  appleJuice: drink('苹果汁', '1L/盒', 12, 0.9, 365, 46, 17, 6, 'mind', 6),
  orangeJuice: drink('橙汁', '450mL/瓶', 5, 0.4, 270, 68, 12, 4, 'hp', 5),
  sourPlum: drink('酸梅汤', '500mL/瓶', 4, 0.5, 365, 58, 11, 6, 'mind', 7),
  herbal: drink('凉茶', '310mL/罐', 4, 0.3, 730, 63, 9, 4, 'mind', 6),
  blackTea: drink('冰红茶', '500mL/瓶', 3, 0.5, 365, 84, 12, 4, 'stamina', 4),
  coffeeCan: drink('罐装咖啡', '250mL/罐', 6, 0.2, 360, 45, 25, 3, 'stamina', 9),
  cocoa: drink('可可奶', '250mL/盒', 4, 0.2, 180, 51, 12, 5, 'mind', 8),
}
