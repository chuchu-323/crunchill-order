/**
 * CRUNCHiLL 訂單、營業狀態、售完與棄單黑名單。
 *
 * 部署：
 * 1. 在 Google 試算表選「擴充功能 → Apps Script」，貼上這份程式（必須綁定試算表）。
 * 2. 部署為網路應用程式：執行身分是自己，存取權限是「任何人」。
 * 3. 把網路應用程式網址填進 Next.js 的 GAS_WEBAPP_URL。
 * 4. 後台帳密填 ADMIN_USERNAME、ADMIN_PASSWORD。
 *
 * 試算表會自動建立「門市狀態」「訂單明細」「棄單計次」「合夥人」「操作紀錄」。
 * 訂單明細固定 10 欄：訂單編號、下單時間、訂購人、聯絡電話、取餐時間、餐點明細、總金額、備註、訂單狀態、LINE_ID。
 * 棄單計次以 LINE User ID 或手機號碼各自累計，任一達到 2 次即鎖定。
 * 合夥人只存姓名和密碼雜湊。操作紀錄記下是哪一位合夥人改了後台。
 */

var STORE_SHEET = "門市狀態";
var ORDER_SHEET = "訂單明細";
var STRIKE_SHEET = "棄單計次";
var PARTNER_SHEET = "合夥人";
var AUDIT_SHEET = "操作紀錄";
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
  if (action === "get_business_hours") return { ok: true, hours: readHours_() };
  if (action === "set_business_hours") return setBusinessHours_(body);
  if (action === "set_sold_out") return setSoldOut_(body);
  if (action === "set_item_notes") return setItemNotes_(body);
  if (action === "update_order") return updateOrder_(body);
  if (action === "mark_noshow") return markNoshow_(body);
  if (action === "mark_complete") return markComplete_(body);
  if (action === "delete_order") return deleteOrder_(body);
  if (action === "unban_user") return unbanUser_(body);
  if (action === "get_admin_data") return adminData_();
  if (action === "get_partners") return { ok: true, partners: readPartners_() };
  if (action === "save_partners") return savePartners_(body);
  if (action === "append_audit") return appendAudit_(body);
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
    itemNotes: store.itemNotes,
    isBanned: isBanned_(text_(body.userId), digits_(body.phone)),
  };
}

function createOrder_(body) {
  var userId = text_(body.userId);
  var phone = digits_(body.phone);
  var store = readStore_();
  if (isBanned_(userId, phone)) return { ok: false, error: "BANNED" };
  if (!store.isOpen || todayClosed_() || beforeNoon_() || pastLastPickup_()) {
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

function setBusinessHours_(body) {
  if (typeof body.hours !== "object" || body.hours === null) return { ok: false, error: "BAD_REQUEST" };
  writeStoreValue_("businessHours", JSON.stringify(body.hours));
  if (todayClosed_()) {
    writeStoreValue_("isOpen", "false");
    writeStoreValue_("closeReason", "今日公休");
    writeStoreValue_("updatedAt", new Date().toISOString());
  } else if (beforeNoon_() || pastLastPickup_()) {
    var hoursReason = String(storeMap_().closeReason || "");
    if (!hoursReason || hoursReason === "今日公休" || autoClosedReason_(hoursReason)) {
      writeStoreValue_("isOpen", "false");
      writeStoreValue_("closeReason", pastLastPickup_() ? "已過最後取餐時間" : "尚未到中午12點");
      writeStoreValue_("updatedAt", new Date().toISOString());
    }
  } else if (String(storeMap_().closeReason || "") === "今日公休") {
    writeStoreValue_("isOpen", "true");
    writeStoreValue_("closeReason", "");
    writeStoreValue_("updatedAt", new Date().toISOString());
  }
  return { ok: true, hours: body.hours };
}

function readHours_() {
  var raw = storeMap_().businessHours || "";
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (parseError) {
    return null;
  }
}

function todaySpec_() {
  var hours = readHours_();
  if (!hours) return null;
  var dateKey = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
  if (hours.dates && hours.dates[dateKey]) return hours.dates[dateKey];
  var weekly = hours.weekly || hours;
  return weekly[taipeiDayKey_()] || null;
}

function todayClosed_() {
  var spec = todaySpec_();
  return Boolean(spec && spec.closed === true);
}

function taipeiMinutes_() {
  var nowText = Utilities.formatDate(new Date(), "Asia/Taipei", "HH:mm");
  var nowParts = nowText.split(":");
  return Number(nowParts[0]) * 60 + Number(nowParts[1]);
}

function beforeNoon_() {
  return taipeiMinutes_() < 12 * 60;
}

function autoClosedReason_(reason) {
  return reason === "已過最後取餐時間" || reason === "尚未到中午12點";
}

function pastLastPickup_() {
  var spec = todaySpec_();
  if (!spec || spec.closed === true || !spec.close) return false;
  var parts = String(spec.close).split(":");
  if (parts.length !== 2) return false;
  var close = Number(parts[0]) * 60 + Number(parts[1]);
  if (!isFinite(close)) return false;
  return taipeiMinutes_() > close;
}

function taipeiDayKey_() {
  var day = Utilities.formatDate(new Date(), "Asia/Taipei", "u");
  if (day === "1") return "mon";
  if (day === "2") return "tue";
  if (day === "3") return "wed";
  if (day === "4") return "thu";
  if (day === "5") return "fri";
  if (day === "6") return "sat";
  return "sun";
}

function setStoreStatus_(body) {
  var isOpen = body.isOpen === true;
  var closeReason = isOpen ? "" : text_(body.closeReason).slice(0, 80);
  if (!isOpen && !closeReason) return { ok: false, error: "REASON_REQUIRED" };
  writeStoreValue_("isOpen", isOpen ? "true" : "false");
  writeStoreValue_("closeReason", closeReason);
  writeStoreValue_("updatedAt", new Date().toISOString());
  SpreadsheetApp.flush();
  record_(body.actor, "營業狀態", isOpen ? "切換為營業中" : "切換為休息中：" + closeReason);
  var store = readStore_();
  if (store.isOpen !== isOpen) return { ok: false, error: "STATUS_NOT_SAVED" };
  return { ok: true, isOpen: store.isOpen, closeReason: store.closeReason, updatedAt: store.updatedAt };
}

function setSoldOut_(body) {
  var names = stringList_(body.soldOutItems).slice(0, 200);
  writeStoreValue_("soldOutItems", JSON.stringify(names));
  writeStoreValue_("updatedAt", new Date().toISOString());
  record_(body.actor, "商品庫存", names.length === 0 ? "全部恢復供應" : "售完 " + names.length + " 項");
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
  record_(body.actor, "標記棄單", text_(body.orderId));
  return { ok: true };
}

function deleteOrder_(body) {
  var found = findOrder_(text_(body.orderId), text_(body.createdAt));
  if (!found) return { ok: true };
  var status = orderStatus_(found.values[COL_STATUS]);
  if (status !== "已棄單") return { ok: false, error: "ORDER_CLOSED" };
  found.sheet.deleteRow(found.rowNumber);
  record_(body.actor, "刪除棄單紀錄", text_(body.orderId));
  return { ok: true };
}

function updateOrder_(body) {
  var found = findOrder_(text_(body.orderId), text_(body.createdAt));
  if (!found) return { ok: false, error: "ORDER_NOT_FOUND" };
  var status = orderStatus_(found.values[COL_STATUS]);
  if (status === "已棄單") return { ok: false, error: "ORDER_CLOSED" };
  var summary = text_(body.itemSummary).slice(0, 500);
  if (!summary) return { ok: false, error: "BAD_REQUEST" };
  var amount = money_(body.total);
  found.sheet.getRange(found.rowNumber, COL_ITEMS + 1).setValue(summary);
  found.sheet.getRange(found.rowNumber, COL_TOTAL + 1).setNumberFormat("0").setValue(amount);
  found.sheet.getRange(found.rowNumber, COL_STATUS + 1).setValue("已完成");
  record_(body.actor, "已取餐並改單", text_(body.orderId) + " NT$" + amount);
  return { ok: true };
}

function setItemNotes_(body) {
  var notes = body.notes;
  if (typeof notes !== "object" || notes === null || Array.isArray(notes)) return { ok: false, error: "BAD_REQUEST" };
  var clean = {};
  var count = 0;
  for (var name in notes) {
    if (!Object.prototype.hasOwnProperty.call(notes, name)) continue;
    var label = text_(name).slice(0, 40);
    var note = text_(notes[name]).slice(0, 80);
    if (!label || !note) continue;
    clean[label] = note;
    count += 1;
    if (count >= 200) break;
  }
  writeStoreValue_("itemNotes", JSON.stringify(clean));
  record_(body.actor, "商品說明", "更新 " + count + " 項");
  return { ok: true, itemNotes: clean };
}

function markComplete_(body) {
  var found = findOrder_(text_(body.orderId), text_(body.createdAt));
  if (!found) return { ok: false, error: "ORDER_NOT_FOUND" };
  var status = orderStatus_(found.values[COL_STATUS]);
  if (status === "已棄單") return { ok: false, error: "ORDER_CLOSED" };
  if (status === "已完成") return { ok: true };
  found.sheet.getRange(found.rowNumber, COL_STATUS + 1).setValue("已完成");
  record_(body.actor, "標記已取餐", text_(body.orderId));
  return { ok: true };
}

function unbanUser_(body) {
  var phones = textList_(body.phones, body.phone);
  var userIds = textList_(body.userIds, body.userId);
  if (phones.length === 0 && userIds.length === 0) return { ok: false, error: "BAD_REQUEST" };
  phones.forEach(function (phone) {
    zeroStrike_("phone", phone);
  });
  userIds.forEach(function (userId) {
    zeroStrike_("userId", userId);
  });
  var shown = phones.map(textPhone_).filter(Boolean).join("、");
  record_(body.actor, "解除黑名單", shown || "LINE 客人");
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
    audits: readAudits_(),
  };
}

function isBanned_(userId, phone) {
  if (userId && strikeCount_("userId", userId) >= BAN_LIMIT) return true;
  if (phone && strikeCount_("phone", phone) >= BAN_LIMIT) return true;
  return false;
}

function readStore_() {
  var values = storeMap_();
  var closedToday = todayClosed_();
  var reason = values.closeReason || "";
  var storedOpen = storeFlagOpen_(values.isOpen);
  if (reason === "今日公休" && !closedToday) storedOpen = true;
  if (closedToday) {
    storedOpen = false;
    if (!reason) reason = "今日公休";
  } else if (pastLastPickup_()) {
    var manualNight = !storedOpen && reason && !autoClosedReason_(reason) && reason !== "今日公休";
    if (!manualNight) {
      if (storedOpen || reason !== "已過最後取餐時間") {
        writeStoreValue_("isOpen", "false");
        writeStoreValue_("closeReason", "已過最後取餐時間");
        writeStoreValue_("updatedAt", new Date().toISOString());
      }
      storedOpen = false;
      reason = "已過最後取餐時間";
    }
  } else if (beforeNoon_()) {
    var manualMorning = !storedOpen && reason && !autoClosedReason_(reason) && reason !== "今日公休";
    if (!manualMorning) {
      if (storedOpen || reason !== "尚未到中午12點") {
        writeStoreValue_("isOpen", "false");
        writeStoreValue_("closeReason", "尚未到中午12點");
        writeStoreValue_("updatedAt", new Date().toISOString());
      }
      storedOpen = false;
      reason = "尚未到中午12點";
    }
  } else if (autoClosedReason_(reason)) {
    writeStoreValue_("isOpen", "true");
    writeStoreValue_("closeReason", "");
    writeStoreValue_("updatedAt", new Date().toISOString());
    storedOpen = true;
    reason = "";
  }
  var soldOut = [];
  try {
    soldOut = JSON.parse(values.soldOutItems || "[]");
  } catch (parseError) {
    soldOut = [];
  }
  var itemNotes = {};
  try {
    itemNotes = JSON.parse(values.itemNotes || "{}");
  } catch (noteError) {
    itemNotes = {};
  }
  return {
    isOpen: storedOpen,
    closeReason: closedToday || reason !== "今日公休" ? reason : "",
    updatedAt: values.updatedAt || "",
    soldOutItems: stringList_(soldOut),
    itemNotes: itemNotes,
  };
}

function storeMap_() {
  var sheet = storeSheet_();
  var rows = sheet.getDataRange().getValues();
  var map = {};
  for (var index = 1; index < rows.length; index += 1) {
    map[String(rows[index][0])] = storeText_(rows[index][1]);
  }
  return map;
}

function storeText_(value) {
  if (value === false) return "false";
  if (value === true) return "true";
  if (value === null || value === undefined || value === "") return "";
  return String(value);
}

function storeFlagOpen_(value) {
  var text = storeText_(value).trim().toLowerCase();
  return text !== "false" && text !== "0";
}

function writeStoreValue_(key, value) {
  var sheet = storeSheet_();
  var rows = sheet.getDataRange().getValues();
  var found = false;
  for (var index = 1; index < rows.length; index += 1) {
    if (String(rows[index][0]) === key) {
      sheet.getRange(index + 1, 2).setNumberFormat("@").setValue(String(value));
      found = true;
    }
  }
  if (!found) sheet.appendRow([key, String(value)]);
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
  var needle = kind === "phone" ? phoneKey_(value) : text_(value);
  if (!needle) return;
  var sheet = strikes_();
  var rows = sheet.getDataRange().getValues();
  for (var index = 1; index < rows.length; index += 1) {
    if (String(rows[index][0]) !== kind) continue;
    var current = kind === "phone" ? phoneKey_(rows[index][1]) : text_(rows[index][1]);
    if (current === needle) sheet.getRange(index + 1, 3).setValue(0);
  }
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

function textList_(many, one) {
  var list = [];
  var push = function (value) {
    var text = text_(value);
    if (!text || list.indexOf(text) !== -1) return;
    list.push(text);
  };
  if (Array.isArray(many)) many.forEach(push);
  push(one);
  return list.slice(0, 30);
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

function readPartners_() {
  var rows = sheetWithHeaders_(PARTNER_SHEET, ["代號", "姓名", "密碼雜湊"]).getDataRange().getValues();
  var list = [];
  var seen = {};
  for (var index = 1; index < rows.length; index += 1) {
    var id = text_(rows[index][0]);
    var name = text_(rows[index][1]).slice(0, 20);
    var pinHash = text_(rows[index][2]);
    if ((id !== "1" && id !== "2" && id !== "3") || !name || pinHash.indexOf("scrypt$") !== 0 || seen[id]) continue;
    seen[id] = true;
    list.push({ id: id, name: name, pinHash: pinHash });
  }
  return list;
}

function savePartners_(body) {
  var incoming = body.partners;
  if (!Array.isArray(incoming) || incoming.length !== 3) return { ok: false, error: "BAD_REQUEST" };
  var rows = [];
  var seen = {};
  for (var index = 0; index < incoming.length; index += 1) {
    var item = incoming[index] || {};
    var id = text_(item.id);
    var name = text_(item.name).slice(0, 20);
    var pinHash = text_(item.pinHash);
    if ((id !== "1" && id !== "2" && id !== "3") || !name || pinHash.indexOf("scrypt$") !== 0 || seen[id]) {
      return { ok: false, error: "BAD_REQUEST" };
    }
    seen[id] = true;
    rows.push([id, name, pinHash]);
  }
  rows.sort(function (left, right) {
    return left[0] < right[0] ? -1 : 1;
  });
  var sheet = sheetWithHeaders_(PARTNER_SHEET, ["代號", "姓名", "密碼雜湊"]);
  var last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, 3).clearContent();
  sheet.getRange(2, 1, 3, 3).setValues(rows);
  sheet.getRange(2, 2, 3, 2).setNumberFormat("@");
  var summary = text_(body.summary);
  if (!summary) {
    summary = rows.map(function (row) {
      return row[1];
    }).join("、");
  }
  record_(body.actor || "初始設定", "更新合夥人密碼", summary);
  return { ok: true };
}

function appendAudit_(body) {
  record_(body.actor, body.label, body.summary);
  return { ok: true };
}

function readAudits_() {
  var rows = sheetWithHeaders_(AUDIT_SHEET, ["時間", "合夥人", "動作", "摘要"]).getDataRange().getValues();
  var list = [];
  for (var index = 1; index < rows.length; index += 1) {
    var action = text_(rows[index][2]);
    if (!action) continue;
    list.push({
      at: iso_(rows[index][0]),
      actor: text_(rows[index][1]),
      action: action,
      summary: text_(rows[index][3]),
    });
  }
  list.sort(function (left, right) {
    return String(right.at).localeCompare(String(left.at));
  });
  if (list.length > 80) list = list.slice(0, 80);
  return list;
}

function record_(actor, action, summary) {
  var name = text_(actor).slice(0, 40);
  if (!name) return;
  var sheet = sheetWithHeaders_(AUDIT_SHEET, ["時間", "合夥人", "動作", "摘要"]);
  var row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, 4).setValues([[new Date().toISOString(), name, text_(action).slice(0, 40), text_(summary).slice(0, 200)]]);
  sheet.getRange(row, 1).setNumberFormat("@").setValue(new Date().toISOString());
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
