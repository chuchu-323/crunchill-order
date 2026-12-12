/**
 * Crunchill 菜單與價格。
 * 改價請改 price；暫時不供應的品項從陣列移除即可。
 */

export type MenuCategory = "signature" | "side" | "sauce";

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  blurb: string;
  category: MenuCategory;
};

export const FLAVORS = [
  { id: "classic", name: "經典美式原味" },
  { id: "spicy", name: "秘製辣味粉" },
] as const;

export type Flavor = (typeof FLAVORS)[number];
export type FlavorId = Flavor["id"];

export const SIGNATURES = [
  {
    id: "cutlet",
    name: "美式脆皮雞排",
    price: 110,
    blurb: "厚切雞排，外皮酥脆、肉質多汁",
    category: "signature",
  },
  {
    id: "drumsticks",
    name: "美式酥炸棒腿 2入",
    price: 95,
    blurb: "兩支棒腿，金黃現炸",
    category: "signature",
  },
  {
    id: "tenders",
    name: "無骨鮮嫩雞柳條 4入",
    price: 105,
    blurb: "四條無骨雞柳，方便邊走邊吃",
    category: "signature",
  },
  {
    id: "platter",
    name: "美式炸雞翅與腿丁拼盤",
    price: 125,
    blurb: "雞翅與腿丁一次帶齊",
    category: "signature",
  },
  {
    id: "wrap",
    name: "美式脆皮炸雞捲餅",
    price: 120,
    blurb: "脆皮炸雞、生菜與沾醬捲進餅皮",
    category: "signature",
  },
] as const satisfies readonly MenuItem[];

export const SIDES = [
  {
    id: "zucchini",
    name: "厚切酥炸櫛瓜",
    price: 65,
    blurb: "厚切櫛瓜，外酥內軟",
    category: "side",
  },
  {
    id: "eggplant",
    name: "塔香酥炸茄子",
    price: 60,
    blurb: "茄子裹粉，帶九層塔香氣",
    category: "side",
  },
  {
    id: "mash",
    name: "招牌綿密薯泥",
    price: 55,
    blurb: "奶油薯泥，熱呼呼上桌",
    category: "side",
  },
  {
    id: "corn",
    name: "濃郁奶油玉米杯",
    price: 50,
    blurb: "甜玉米配奶油，一杯剛剛好",
    category: "side",
  },
] as const satisfies readonly MenuItem[];

export const SAUCES = [
  {
    id: "buffalo",
    name: "水牛城辣醬 (Buffalo)",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "ranch",
    name: "經典田園醬 (Ranch)",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "lemon-herb",
    name: "檸檬香草美乃滋",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "honey-mustard",
    name: "蜂蜜芥末醬",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "pepper-gravy",
    name: "黑胡椒奶油棕色肉汁",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "truffle",
    name: "松露酸奶醬",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "sriracha",
    name: "是拉差辣醬美乃滋",
    price: 20,
    blurb: "",
    category: "sauce",
  },
  {
    id: "salted-caramel",
    name: "鹹焦糖辣蜂蜜沾醬",
    price: 20,
    blurb: "",
    category: "sauce",
  },
] as const satisfies readonly MenuItem[];

export type SignatureItem = (typeof SIGNATURES)[number];
export type SideItem = (typeof SIDES)[number];
export type SauceItem = (typeof SAUCES)[number];
export type SauceId = SauceItem["id"];
export type SimpleItem = SideItem | SauceItem;

export const MENU_SECTIONS = [
  {
    id: "signature",
    title: "招牌現炸主餐",
    hint: "點餐後必選口味，並免費任選 1 款沾醬",
    items: SIGNATURES,
  },
  {
    id: "side",
    title: "特色炸物與熱配菜",
    hint: "可直接加入購物車，並調整數量",
    items: SIDES,
  },
  {
    id: "sauce",
    title: "手作靈魂沾醬",
    hint: "主餐免費附 1 款；單點加購每份 NT$ 20",
    items: SAUCES,
  },
] as const;
