/**
 * CRUNCHiLL 訂單、營業狀態、售完與棄單黑名單。
 *
 * 部署：
 * 1. 在 Google 試算表選「擴充功能 → Apps Script」，貼上這份程式（必須綁定試算表）。
 * 2. 部署為網路應用程式：執行身分是自己，存取權限是「任何人」。
 * 3. 把網路應用程式網址填進 Next.js 的 GAS_WEBAPP_URL。
 * 4. 後台帳密填 ADMIN_USERNAME、ADMIN_PASSWORD。
 *
 * 試算表會自動建立「門市狀態」「訂單明細」「棄單計次」三個工作表。
 * 訂單明細固定 10 欄：訂單編號、下單時間、訂購人、聯絡電話、取餐時間、餐點明細、總金額、備註、訂單狀態、LINE_ID。
 * 棄單計次以 LINE User ID 或手機號碼各自累計，任一達到 2 次即鎖定。
 */

var STORE_SHEET = "門市狀態";
var ORDER_SHEET = "訂單明細";
var STRIKE_SHEET = "棄單計次";
var BAN_LIMIT = 2;
var ORDER_HEADERS = ["訂單編號", "下單時間", "訂購人", "聯絡電話", "取餐時間", "餐點明細", "總金額", "備註", "訂單狀態", "LINE_ID"];
var COL_CODE = 0;
var COL_TIME = 1;
var COL_NAME = 2;
var COL_PHONE = 3;
var COL_PICKUP = 4;
var COL_ITEMS = 5;
var COL_TOTAL = 6;
var COL_NOTE = 7;
var COL_STATUS = 8;
var COL_LINE = 9;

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
  if (action === "mark_complete") return markComplete_(body);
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
  var amount = money_(body.total);
  var pickupTime = text_(body.pickupTime).slice(0, 80);
  if (!pickupTime) {
    pickupTime = [text_(body.pickupDate), text_(body.pickupLabel)].filter(Boolean).join(" ").slice(0, 80);
  }
  var phoneText = phone;
  var lineId = userId.slice(0, 80);
  var rowNumber = sheet.getLastRow() + 1;
  sheet.getRange(rowNumber, 1, 1, ORDER_HEADERS.length).setValues([[
    text_(body.pickupCode).slice(0, 20),
    new Date().toISOString(),
    text_(body.name).slice(0, 40),
    phoneText,
    pickupTime,
    text_(body.itemSummary).slice(0, 500),
    amount,
    text_(body.note).slice(0, 200),
    "待取餐",
    lineId,
  ]]);
  sheet.getRange(rowNumber, COL_TIME + 1).setNumberFormat("@").setValue(new Date().toISOString());
  sheet.getRange(rowNumber, COL_PHONE + 1).setNumberFormat("@").setValue(phoneText);
  sheet.getRange(rowNumber, COL_TOTAL + 1).setNumberFormat("0").setValue(amount);
  sheet.getRange(rowNumber, COL_LINE + 1).setNumberFormat("@").setValue(lineId);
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
  var found = findOrder_(text_(body.orderId), text_(body.createdAt));
  if (!found) return { ok: false, error: "ORDER_NOT_FOUND" };
  var status = orderStatus_(found.values[COL_STATUS]);
  if (status === "已棄單") return { ok: true };
  if (status === "已完成" || status === "已取餐") return { ok: false, error: "ORDER_CLOSED" };
  found.sheet.getRange(found.rowNumber, COL_STATUS + 1).setValue("已棄單");
  bumpStrike_("userId", text_(found.values[COL_LINE]));
  bumpStrike_("phone", digits_(found.values[COL_PHONE]));
  return { ok: true };
}

function markComplete_(body) {
  var found = findOrder_(text_(body.orderId), text_(body.createdAt));
  if (!found) return { ok: false, error: "ORDER_NOT_FOUND" };
  var status = orderStatus_(found.values[COL_STATUS]);
  if (status === "已棄單") return { ok: false, error: "ORDER_CLOSED" };
  if (status === "已完成") return { ok: true };
  found.sheet.getRange(found.rowNumber, COL_STATUS + 1).setValue("已完成");
  return { ok: true };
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
    var code = text_(rows[index][COL_CODE]);
    if (!code) continue;
    var pickup = splitPickup_(rows[index][COL_PICKUP]);
    var items = parseItems_(rows[index][COL_ITEMS]);
    var pieces = 0;
    items.forEach(function (item) {
      pieces += item.count;
    });
    orders.push({
      id: code,
      createdAt: iso_(rows[index][COL_TIME]),
      userId: text_(rows[index][COL_LINE]),
      name: text_(rows[index][COL_NAME]),
      phone: digits_(rows[index][COL_PHONE]) || text_(rows[index][COL_PHONE]),
      pickupDate: pickup.pickupDate,
      pickupLabel: pickup.pickupLabel,
      itemSummary: text_(rows[index][COL_ITEMS]),
      itemCounts: items,
      total: money_(rows[index][COL_TOTAL]),
      pieceCount: pieces,
      status: orderStatus_(rows[index][COL_STATUS]),
      note: text_(rows[index][COL_NOTE]),
    });
  }
  orders.sort(function (left, right) {
    return String(right.createdAt).localeCompare(String(left.createdAt));
  });
  if (orders.length > 500) orders = orders.slice(0, 500);
  return {
    ok: true,
    store: store,
    orders: orders,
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
  var stored = kind === "phone" ? textPhone_(value) : text_(value);
  if (!stored) return;
  var found = findStrike_(kind, stored);
  if (!found) {
    var sheet = strikes_();
    var row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, 3).setValues([[kind, stored, 1]]);
    sheet.getRange(row, 2).setNumberFormat("@").setValue(stored);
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
  var needle = kind === "phone" ? phoneKey_(value) : text_(value);
  if (!needle) return null;
  var rows = strikes_().getDataRange().getValues();
  for (var index = 1; index < rows.length; index += 1) {
    if (String(rows[index][0]) !== kind) continue;
    var current = kind === "phone" ? phoneKey_(rows[index][1]) : text_(rows[index][1]);
    if (current === needle) return { row: index + 1, count: number_(rows[index][2]) };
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
  var sheet = sheetWithHeaders_(ORDER_SHEET, ORDER_HEADERS);
  ensureHeaders_(sheet, ORDER_HEADERS);
  return sheet;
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

function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  } else {
    var current = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    var matches = headers.every(function (header, index) {
      return String(current[index] || "") === header;
    });
    if (!matches) {
      var looksLikeHeader = current.some(function (cell) {
        var label = String(cell || "");
        return headers.indexOf(label) !== -1 || label === "id" || label === "createdAt" || label === "pickupCode";
      });
      if (!looksLikeHeader) sheet.insertRowBefore(1);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  var height = Math.max(sheet.getMaxRows(), 1);
  sheet.getRange(1, COL_PHONE + 1, height, 1).setNumberFormat("@");
  sheet.getRange(1, COL_TOTAL + 1, height, 1).setNumberFormat("0");
  sheet.getRange(1, COL_LINE + 1, height, 1).setNumberFormat("@");
}

function findOrder_(orderId, createdAt) {
  if (!orderId) return null;
  var sheet = orders_();
  var rows = sheet.getDataRange().getValues();
  var found = null;
  for (var index = 1; index < rows.length; index += 1) {
    if (text_(rows[index][COL_CODE]) !== orderId) continue;
    if (createdAt && iso_(rows[index][COL_TIME]) !== createdAt) continue;
    found = { sheet: sheet, rowNumber: index + 1, values: rows[index] };
  }
  return found;
}

function splitPickup_(value) {
  var text = text_(value);
  var match = /^(\d{4}\/\d{2}\/\d{2})\s+([\s\S]+)$/.exec(text);
  if (!match) return { pickupDate: "", pickupLabel: text };
  return { pickupDate: match[1], pickupLabel: match[2] };
}

function parseItems_(value) {
  return text_(value)
    .split(/\n|、/)
    .map(function (line) {
      var item = text_(line);
      var match = /^(.*) x(\d+)$/.exec(item);
      if (!match) return { name: item, count: item ? 1 : 0 };
      return { name: text_(match[1]), count: number_(match[2]) };
    })
    .filter(function (item) {
      return item.name && item.count > 0;
    });
}

function orderStatus_(value) {
  var status = text_(value);
  if (status === "已完成" || status === "已棄單" || status === "待取餐") return status;
  if (!status || status === "正常") return "待取餐";
  return status;
}

function money_(value) {
  var amount = Number(value);
  if (!isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount);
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

function phoneKey_(value) {
  var digits = digits_(value);
  if (digits.indexOf("886") === 0) digits = digits.substring(3);
  return digits.replace(/^0+/, "");
}

function textPhone_(value) {
  var key = phoneKey_(value);
  if (key.length === 9) return "0" + key;
  return digits_(value);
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
