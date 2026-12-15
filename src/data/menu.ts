/**
 * CRUNCHiLL 菜單與價格。
 * 改價請改各品項的 price；C 區改 listPrice（單點）與 addonPrice（加購價）。
 * 不供應的品項從陣列移除即可。
 */

export const TRUFFLE_UPGRADE_PRICE = 10;
export const SPARKLING_UPGRADE_PRICE = 10;

export const FREE_SAUCES = [
  { id: "buffalo", name: "水牛城辣醬" },
  { id: "ranch", name: "鄉村田園醬" },
  { id: "lemongrass", name: "檸檬香茅美乃滋醬" },
  { id: "smoked-honey", name: "煙燻蜂蜜芥末醬" },
  { id: "sriracha", name: "是拉差美乃滋辣醬" },
  { id: "pepper-gravy", name: "黑胡椒奶油肉汁" },
  { id: "salted-caramel", name: "鹹焦糖辣蜂蜜醬" },
] as const;

export const TRUFFLE_SAUCE = { id: "truffle", name: "松露酸奶醬" } as const;

export type FreeSauceId = (typeof FREE_SAUCES)[number]["id"];

export type SauceChoice =
  | { kind: "included"; id: FreeSauceId; name: string }
  | { kind: "truffle"; id: "truffle"; name: string };

export const CUTLET = {
  id: "cutlet",
  name: "CRUNCHiLL 雞排",
  price: 125,
  blurb: "使用去骨大雞胸，炸完表面會撒一些香料粉",
  category: "cutlet",
} as const;

export const ZONE_A = [
  { id: "drumsticks", name: "滿足大雞腿(兩支)", price: 180, category: "zone-a" },
  { id: "tenders", name: "脆片雞柳條", price: 180, category: "zone-a" },
  { id: "bites", name: "酥脆雞腿丁", price: 180, category: "zone-a" },
  { id: "wings", name: "特製雞翅", price: 180, category: "zone-a" },
] as const;

export const ZONE_B = [
  { id: "eggplant", name: "美式香料茄子", price: 120, category: "zone-b" },
  { id: "zucchini", name: "爆汁櫛瓜", price: 120, category: "zone-b" },
  { id: "onion-rings", name: "真。洋蔥圈", price: 120, category: "zone-b" },
  { id: "fries", name: "超chill 細薯條", price: 120, category: "zone-b" },
  { id: "cheese-balls", name: "起司薯球", price: 120, category: "zone-b" },
  { id: "mozzarella", name: "莫札瑞拉起司條", price: 120, category: "zone-b" },
] as const;

export const ZONE_C = [
  { id: "mash", name: "叭噗叭噗肉汁薯泥", listPrice: 80, addonPrice: 65, category: "zone-c" },
  { id: "corn", name: "美墨香甜玉米杯杯", listPrice: 80, addonPrice: 65, category: "zone-c" },
] as const;

export const DRINKS = [
  { id: "coke", name: "罐裝可樂", price: 30, category: "drink", inCombo: true },
  { id: "sprite", name: "罐裝雪碧", price: 30, category: "drink", inCombo: true },
  { id: "mango", name: "芒果氣泡飲", price: 60, category: "drink", inCombo: false },
  { id: "guava-orange", name: "芭樂柳橙氣泡飲", price: 60, category: "drink", inCombo: false },
  { id: "grape-cranberry", name: "葡萄蔓越莓氣泡飲", price: 60, category: "drink", inCombo: false },
  { id: "tea", name: "無糖茶", price: 40, category: "drink", inCombo: true },
] as const;

export const COMBOS = [
  {
    id: "solo",
    name: "單人餐",
    price: 289,
    chickenCount: 1,
    sideCount: 1,
    drinkCount: 1,
    extraSauceCount: 0,
    includesTruffle: false,
    friesLabel: "超chill 細薯條 1 份",
  },
  {
    id: "duo",
    name: "雙人餐",
    price: 560,
    chickenCount: 2,
    sideCount: 2,
    drinkCount: 2,
    extraSauceCount: 0,
    includesTruffle: false,
    friesLabel: "雙人份細薯條",
  },
  {
    id: "quad",
    name: "四人餐",
    price: 999,
    chickenCount: 4,
    sideCount: 2,
    drinkCount: 4,
    extraSauceCount: 2,
    includesTruffle: true,
    friesLabel: "四人份細薯條",
  },
] as const;

export const ALA_CARTE_SAUCES = [
  ...FREE_SAUCES.map((sauce) => ({
    id: sauce.id,
    name: sauce.name,
    price: 30,
    category: "sauce" as const,
  })),
  {
    id: TRUFFLE_SAUCE.id,
    name: TRUFFLE_SAUCE.name,
    price: 40,
    category: "sauce" as const,
  },
];

export type ZoneAItem = (typeof ZONE_A)[number];
export type ZoneBItem = (typeof ZONE_B)[number];
export type ZoneCItem = (typeof ZONE_C)[number];
export type DrinkItem = (typeof DRINKS)[number];
export type ComboDef = (typeof COMBOS)[number];
export type AlaCarteSauce = (typeof ALA_CARTE_SAUCES)[number];

export type CatalogSimple =
  | {
      id: string;
      name: string;
      category: "cutlet" | "zone-b" | "drink" | "sauce";
      price: number;
    }
  | {
      id: string;
      name: string;
      category: "zone-c";
      listPrice: number;
      addonPrice: number;
    };

export function isComboDrink(drink: DrinkItem): drink is DrinkItem & { inCombo: true } {
  return drink.inCombo;
}

export const COMBO_DRINKS = DRINKS.filter(isComboDrink);

const SPARKLING_IDS = ["mango", "guava-orange", "grape-cranberry"] as const;

export function isSparklingDrink(id: string): boolean {
  return (SPARKLING_IDS as readonly string[]).includes(id);
}

export const SPARKLING_DRINKS = DRINKS.filter((drink) => isSparklingDrink(drink.id));

export function sauceFromValue(value: string): SauceChoice | null {
  if (value === TRUFFLE_SAUCE.id) {
    return { kind: "truffle", id: "truffle", name: TRUFFLE_SAUCE.name };
  }
  const sauce = FREE_SAUCES.find((item) => item.id === value);
  if (!sauce) return null;
  return { kind: "included", id: sauce.id, name: sauce.name };
}

export function describeSauce(sauce: SauceChoice): string {
  if (sauce.kind === "truffle") return `升級松露酸奶醬 +$${TRUFFLE_UPGRADE_PRICE}`;
  return sauce.name;
}

const SAUCE_HEAT = {
  buffalo: 2,
  sriracha: 1,
  "salted-caramel": 0.5,
} as const;

const CHEF_PICK_IDS = ["salted-caramel", "tenders", "zucchini"] as const;
const SPECIAL_IDS = ["eggplant"] as const;

export type HeatLevel = (typeof SAUCE_HEAT)[keyof typeof SAUCE_HEAT];

export function sauceHeat(id: string): HeatLevel | null {
  if (Object.prototype.hasOwnProperty.call(SAUCE_HEAT, id)) {
    return SAUCE_HEAT[id as keyof typeof SAUCE_HEAT];
  }
  return null;
}

export function isChefPick(id: string): boolean {
  return (CHEF_PICK_IDS as readonly string[]).includes(id);
}

export function isSpecialItem(id: string): boolean {
  return (SPECIAL_IDS as readonly string[]).includes(id);
}

/** 下拉選單無法放圖示時，用文字帶出同樣的帶辣感、推薦與 special。 */
export function markedName(id: string, name: string): string {
  const notes: string[] = [];
  const heat = sauceHeat(id);
  if (heat === 2) notes.push("較有存在感");
  else if (heat === 1) notes.push("帶點辣感");
  else if (heat === 0.5) notes.push("溫和微辣");
  if (isChefPick(id)) notes.push("主廚推薦");
  if (isSpecialItem(id)) notes.push("special");
  return notes.length > 0 ? `${name}（${notes.join("・")}）` : name;
}

export const MENU_NAV = [
  { id: "cutlet", label: "招牌單點" },
  { id: "zone-a", label: "A區" },
  { id: "zone-b", label: "B區" },
  { id: "zone-c", label: "C區" },
  { id: "drinks", label: "飲品" },
  { id: "combos", label: "超爽套餐" },
  { id: "sauces", label: "醬料" },
] as const;

export const FRIES_NAME = ZONE_B.find((item) => item.id === "fries")?.name ?? "超chill 細薯條";

/** 後台庫存卡片使用的品項名稱，順序與菜單分類一致。 */
export const INVENTORY_GROUPS: { title: string; names: readonly string[] }[] = [
  { title: "招牌單點", names: [CUTLET.name] },
  { title: "Ａ區 CRUNCHiLL 獨家炸雞區", names: ZONE_A.map((item) => item.name) },
  { title: "B區 CRUNCHiLL 快樂點心區", names: ZONE_B.map((item) => item.name) },
  { title: "C區 CRUNCHiLL 副食區", names: ZONE_C.map((item) => item.name) },
  { title: "飲品", names: DRINKS.map((item) => item.name) },
  { title: "CRUNCHiLL 超爽套餐", names: COMBOS.map((item) => item.name) },
  { title: "單點 美式醬料區", names: ALA_CARTE_SAUCES.map((item) => item.name) },
];
