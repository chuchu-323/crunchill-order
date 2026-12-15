/**
 * CRUNCHiLL 訂單、營業狀態、售完與棄單黑名單。
 *
 * 部署：
 * 1. 在 Google 試算表選「擴充功能 → Apps Script」，貼上這份程式（必須綁定試算表）。
 * 2. 部署為網路應用程式：執行身分是自己，存取權限是「任何人」。
 * 3. 把網路應用程式網址填進 Next.js 的 GAS_WEBAPP_URL。
 * 4. 後台帳密填 ADMIN_USERNAME、ADMIN_PASSWORD。
 *
 * 試算表會自動建立「門市狀態」「訂單」「棄單計次」三個工作表。
 * 棄單計次以 LINE User ID 或手機號碼各自累計，任一達到 2 次即鎖定。
 */

var STORE_SHEET = "門市狀態";
var ORDER_SHEET = "訂單";
var STRIKE_SHEET = "棄單計次";
var BAN_LIMIT = 2;
var ORDER_HEADERS = [
  "id",
  "createdAt",
  "userId",
  "name",
  "phone",
  "pickupDate",
  "pickupLabel",
  "itemSummary",
  "itemCounts",
  "total",
  "pieceCount",
  "status",
  "orderText",
  "pickupCode",
];

function doGet() {
  return json_({ ok: true, service: "crunchill" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = {};
    try {
      body = JSON.parse((e.postData && e.postData.contents) || "{}");
    } catch (parseError) {
      body = {};
    }
    return json_(handle_(body || {}));
  } catch (error) {
    return json_({ ok: false, error: "GAS_ERROR", message: String(error) });
  } finally {
    lock.releaseLock();
  }
}

function handle_(body) {
  var action = String(body.action || "");
  if (action === "check_status") return checkStatus_(body);
  if (action === "create_order") return createOrder_(body);
  if (action === "set_store_status") return setStoreStatus_(body);
  if (action === "set_sold_out") return setSoldOut_(body);
  if (action === "mark_noshow") return markNoshow_(body);
  if (action === "unban_user") return unbanUser_(body);
  if (action === "get_admin_data") return adminData_();
  return { ok: false, error: "UNKNOWN_ACTION" };
}

function checkStatus_(body) {
  var store = readStore_();
  return {
    ok: true,
    isOpen: store.isOpen,
    closeReason: store.closeReason,
    updatedAt: store.updatedAt,
    soldOutItems: store.soldOutItems,
    isBanned: isBanned_(text_(body.userId), digits_(body.phone)),
  };
}

function createOrder_(body) {
  var userId = text_(body.userId);
  var phone = digits_(body.phone);
  var store = readStore_();
  if (isBanned_(userId, phone)) return { ok: false, error: "BANNED" };
  if (!store.isOpen) {
    return { ok: false, error: "STORE_CLOSED", closeReason: store.closeReason, isOpen: false };
  }
  var names = stringList_(body.itemNames);
  var conflicts = names.filter(function (name) {
    return store.soldOutItems.indexOf(name) !== -1;
  });
  if (conflicts.length > 0) {
    return { ok: false, error: "ITEM_SOLD_OUT", conflictItems: conflicts };
  }
  var sheet = orders_();
  var counts = Array.isArray(body.itemCounts) ? body.itemCounts : [];
  sheet.appendRow([
    Utilities.getUuid(),
    new Date().toISOString(),
    userId,
    text_(body.name).slice(0, 40),
    phone,
    text_(body.pickupDate).slice(0, 20),
    text_(body.pickupLabel).slice(0, 40),
    text_(body.itemSummary).slice(0, 500),
    JSON.stringify(counts).slice(0, 4000),
    number_(body.total),
    number_(body.pieceCount),
    "正常",
    text_(body.orderText).slice(0, 4000),
    text_(body.pickupCode).slice(0, 20),
  ]);
  return { ok: true };
}

function setStoreStatus_(body) {
  var isOpen = body.isOpen === true;
  var closeReason = isOpen ? "" : text_(body.closeReason).slice(0, 80);
  if (!isOpen && !closeReason) return { ok: false, error: "REASON_REQUIRED" };
  writeStoreValue_("isOpen", isOpen ? "true" : "false");
  writeStoreValue_("closeReason", closeReason);
  writeStoreValue_("updatedAt", new Date().toISOString());
  return { ok: true };
}

function setSoldOut_(body) {
  var names = stringList_(body.soldOutItems).slice(0, 200);
  writeStoreValue_("soldOutItems", JSON.stringify(names));
  writeStoreValue_("updatedAt", new Date().toISOString());
  return { ok: true, soldOutItems: names };
}

function markNoshow_(body) {
  var orderId = text_(body.orderId);
  var sheet = orders_();
  var rows = sheet.getDataRange().getValues();
  for (var index = 1; index < rows.length; index += 1) {
    if (String(rows[index][0]) !== orderId) continue;
    if (String(rows[index][11]) === "已棄單") return { ok: true };
    sheet.getRange(index + 1, 12).setValue("已棄單");
    bumpStrike_("userId", String(rows[index][2] || ""));
    bumpStrike_("phone", digits_(rows[index][4]));
    return { ok: true };
  }
  return { ok: false, error: "ORDER_NOT_FOUND" };
}

function unbanUser_(body) {
  zeroStrike_("userId", text_(body.userId));
  zeroStrike_("phone", digits_(body.phone));
  return { ok: true };
}

function adminData_() {
  var store = readStore_();
  var rows = orders_().getDataRange().getValues();
  var orders = [];
  for (var index = 1; index < rows.length; index += 1) {
    var counts = [];
    try {
      counts = JSON.parse(String(rows[index][8] || "[]"));
    } catch (parseError) {
      counts = [];
    }
    orders.push({
      id: String(rows[index][0] || ""),
      createdAt: iso_(rows[index][1]),
      userId: String(rows[index][2] || ""),
      name: String(rows[index][3] || ""),
      phone: String(rows[index][4] || ""),
      pickupDate: String(rows[index][5] || ""),
      pickupLabel: String(rows[index][6] || ""),
      itemSummary: String(rows[index][7] || ""),
      itemCounts: counts,
      total: number_(rows[index][9]),
      pieceCount: number_(rows[index][10]),
      status: String(rows[index][11] || "正常"),
    });
  }
  if (orders.length > 500) orders = orders.slice(orders.length - 500);
  return {
    ok: true,
    store: store,
    orders: orders.reverse(),
    strikes: readStrikes_(),
  };
}

function isBanned_(userId, phone) {
  if (userId && strikeCount_("userId", userId) >= BAN_LIMIT) return true;
  if (phone && strikeCount_("phone", phone) >= BAN_LIMIT) return true;
  return false;
}

function readStore_() {
  var values = storeMap_();
  var soldOut = [];
  try {
    soldOut = JSON.parse(values.soldOutItems || "[]");
  } catch (parseError) {
    soldOut = [];
  }
  return {
    isOpen: values.isOpen !== "false",
    closeReason: values.closeReason || "",
    updatedAt: values.updatedAt || "",
    soldOutItems: stringList_(soldOut),
  };
}

function storeMap_() {
  var sheet = storeSheet_();
  var rows = sheet.getDataRange().getValues();
  var map = {};
  for (var index = 1; index < rows.length; index += 1) {
    map[String(rows[index][0])] = String(rows[index][1] || "");
  }
  return map;
}

function writeStoreValue_(key, value) {
  var sheet = storeSheet_();
  var rows = sheet.getDataRange().getValues();
  for (var index = 1; index < rows.length; index += 1) {
    if (String(rows[index][0]) === key) {
      sheet.getRange(index + 1, 2).setValue(value);
      return;
    }
  }
  sheet.appendRow([key, value]);
}

function bumpStrike_(kind, value) {
  if (!value) return;
  var found = findStrike_(kind, value);
  if (!found) {
    strikes_().appendRow([kind, value, 1]);
    return;
  }
  strikes_().getRange(found.row, 3).setValue(found.count + 1);
}

function zeroStrike_(kind, value) {
  if (!value) return;
  var found = findStrike_(kind, value);
  if (!found) return;
  strikes_().getRange(found.row, 3).setValue(0);
}

function strikeCount_(kind, value) {
  var found = findStrike_(kind, value);
  return found ? found.count : 0;
}

function findStrike_(kind, value) {
  if (!value) return null;
  var rows = strikes_().getDataRange().getValues();
  for (var index = 1; index < rows.length; index += 1) {
    if (String(rows[index][0]) === kind && String(rows[index][1]) === value) {
      return { row: index + 1, count: number_(rows[index][2]) };
    }
  }
  return null;
}

function readStrikes_() {
  var rows = strikes_().getDataRange().getValues();
  var list = [];
  for (var index = 1; index < rows.length; index += 1) {
    var count = number_(rows[index][2]);
    var value = String(rows[index][1] || "");
    if (!value || count <= 0) continue;
    list.push({ kind: String(rows[index][0]) === "phone" ? "phone" : "userId", value: value, count: count });
  }
  return list;
}

function storeSheet_() {
  return sheetWithHeaders_(STORE_SHEET, ["key", "value"]);
}

function orders_() {
  return sheetWithHeaders_(ORDER_SHEET, ORDER_HEADERS);
}

function strikes_() {
  return sheetWithHeaders_(STRIKE_SHEET, ["kind", "value", "count"]);
}

function sheetWithHeaders_(name, headers) {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("請從試算表的擴充功能開啟 Apps Script，再部署這份指令碼。");
  }
  var sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(name);
    sheet.appendRow(headers);
    return sheet;
  }
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
  return sheet;
}

function stringList_(value) {
  if (!Array.isArray(value)) return [];
  var seen = {};
  var list = [];
  value.forEach(function (item) {
    var name = text_(item);
    if (!name || seen[name]) return;
    seen[name] = true;
    list.push(name);
  });
  return list;
}

function text_(value) {
  return String(value == null ? "" : value).trim();
}

function digits_(value) {
  return text_(value).replace(/\D/g, "");
}

function number_(value) {
  var parsed = Number(value);
  if (!isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed);
}

function iso_(value) {
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value.getTime())) {
    return value.toISOString();
  }
  return text_(value);
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
