/**
 * 扫描全能王 · 会员权益完整注入 (Loon 版, 原作者 your98k, Stash v2.1.0 改编)
 *
 * 与 Stash 版的区别, 只有参数来源:
 *   Stash: $argument 是 JSON 字符串, 如 '{"enabled":true,"expiry":2013017600,...}'
 *   Loon 插件: argument=[{enabled},{expiry},{quota},{verbose}] 时 $argument 是 Object,
 *              字段值保留 Boolean / Number 类型, 直接用 $argument.enabled 读。
 *   注意: 参数名不能叫 enable —— 它是 Loon 脚本自身的保留字段名,
 *   用 {enable} 会报 undefined-plugin-argument, 脚本直接 evaluate failed。
 *   (2026-12-25 抓包实证: 8 次 query_property 全部 evaluate failed, 返回原样)
 *   Loon 本地脚本: argument="..." 字符串时, 按 JSON 解析。
 * 本版三种形态都兼容, 其余改写逻辑与原版完全一致。
 *
 * 旧 mock 版只骗到「会员标识」, 丢掉了配额字段, 所以 App 显示会员但高级功能
 * 仍按免费额度走。本版在服务器真实响应上做增量补写, 不重建 JSON。
 *
 * 参数:
 *   {"enabled":true,"expiry":2013017600,"quota":9999999,"verbose":false}
 */
(function () {
  var DEFAULT_EXPIRY = 2013017600; // 2033-10-15, int32 安全区
  var DEFAULT_QUOTA = 9999999;
  var PURCHASE_DATE = 1609897624; // 页面里 initial_tm 的真实值, 保持一致更自然

  function trim(s) {
    return String(s === undefined || s === null ? '' : s).replace(/^\s+|\s+$/g, '');
  }

  var cfg = { enable: true, expiry: DEFAULT_EXPIRY, quota: DEFAULT_QUOTA, verbose: false };

  try {
    var raw = typeof $argument === 'undefined' ? null : $argument;
    var o = null;
    if (raw && typeof raw === 'object') {
      if (Object.prototype.toString.call(raw) === '[object Array]') {
        // 插件对象参数被传成数组时: 顺序 = [enabled, expiry, quota, verbose]
        o = { enabled: raw[0], expiry: raw[1], quota: raw[2], verbose: raw[3] };
      } else {
        o = raw;
      }
    } else if (raw && typeof raw === 'string' && trim(raw).charAt(0) === '{') {
      // Stash / Loon 字符串参数: JSON
      o = JSON.parse(raw);
    }
    if (o) {
      var en = ('enabled' in o) ? o.enabled : o.enable; // 兼容旧名
      if (en === false || en === 'false' || en === 0) cfg.enable = false;
      if (o.verbose === true || o.verbose === 'true') cfg.verbose = true;
      var e = parseInt(o.expiry, 10);
      if (e > 0 && e < 2147483647) cfg.expiry = e;
      var q = parseInt(o.quota, 10);
      if (q > 0) cfg.quota = q;
    }
  } catch (e) {
    /* 参数坏了走默认值, 不影响放行 */
  }

  function log(msg) {
    try {
      if (cfg.verbose) console.log('camscanner: ' + msg);
    } catch (e) { /* 日志失败不影响主流程 */ }
  }

  if (!cfg.enable) {
    log('disabled');
    $done({});
    return;
  }

  var body = ($response && $response.body) || '';
  if (typeof body !== 'string') {
    // octet-stream 类响应在 Loon 里可能以 Uint8Array / ArrayBuffer 到达, 转成字符串再解析
    try {
      if (typeof TextDecoder !== 'undefined') {
        body = new TextDecoder('utf-8').decode(body);
      } else if (body && body.length !== undefined) {
        var chars = [];
        for (var bi = 0; bi < body.length; bi++) chars.push(String.fromCharCode(body[bi] & 0xff));
        body = chars.join('');
      } else {
        body = String(body);
      }
    } catch (e) {
      log('skip: body not string, decode failed');
      $done({});
      return;
    }
  }
  if (body === '') {
    log('skip: empty body');
    $done({});
    return;
  }

  var root;
  try {
    root = JSON.parse(body);
  } catch (e) {
    log('skip: not json');
    $done({});
    return;
  }

  if (!root || typeof root !== 'object') {
    log('skip: not object');
    $done({});
    return;
  }

  function isObj(v) {
    return !!v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]';
  }

  // 业务错误码不是 0 时不碰, 避免把报错响应改成「成功」
  if (root.ret !== undefined && root.ret !== null && String(root.ret) !== '0' && String(root.ret) !== '') {
    log('skip: ret=' + root.ret);
    $done({});
    return;
  }

  // ── 定位容器: 正常是 data, 个别形态把会员字段直接放根上 ──────────
  var d = isObj(root.data) ? root.data : null;

  // ── 找会员节点: 按结构认, 不认死键名 ────────────────────────────
  // 判据: 键名含 vip_property / cs_vip, 或对象里出现 vip_type / expiry 这类会员专有字段
  function looksLikeVip(v) {
    if (!isObj(v)) return false;
    if ('vip_type' in v || 'is_super_vip' in v || 'svip' in v) return true;
    if ('expiry' in v && ('grade' in v || 'group1_paid' in v || 'auto_renewal' in v)) return true;
    return false;
  }

  var vip = null;
  var vipKey = '';

  function scan(container, depth) {
    if (!isObj(container) || depth > 2 || vip) return;
    var keys = Object.keys(container);
    // 第一优先: 名字明确指向会员属性的键
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = container[k];
      if (!isObj(v)) continue;
      if (/vip_property|^cs_vip$/i.test(k)) { vip = v; vipKey = k; return; }
    }
    // 第二优先: 结构上像会员节点
    for (var j = 0; j < keys.length; j++) {
      var k2 = keys[j];
      if (looksLikeVip(container[k2])) { vip = container[k2]; vipKey = k2; return; }
    }
    // 第三优先: 往下一层找 (data 里可能还套一层)
    for (var m = 0; m < keys.length; m++) {
      var v2 = container[keys[m]];
      if (isObj(v2)) scan(v2, depth + 1);
      if (vip) return;
    }
  }

  if (d) {
    scan(d, 0);
  } else {
    scan(root, 0);
  }

  // 字符串形态: 会员属性被二次编码成 JSON 字符串
  var vipAsString = false;
  var vipHolder = null;
  if (!vip) {
    var holder = d || root;
    var cands = Object.keys(holder);
    for (var ci = 0; ci < cands.length; ci++) {
      var cv = holder[cands[ci]];
      if (typeof cv === 'string' && cv.charAt(0) === '{') {
        try {
          var parsed = JSON.parse(cv);
          if (looksLikeVip(parsed)) {
            vip = parsed; vipKey = cands[ci];
            vipAsString = true; vipHolder = holder;
            break;
          }
        } catch (e) { /* 不是 JSON, 跳过 */ }
      }
    }
  }

  // 兜底: 重建容器与节点。到这里说明服务器没下发会员字段 (或下发了空结构)
  if (!d) {
    // 会员节点原来挂在根上时, 建出 data 后把它挪进去 —— 客户端读的是 data 层
    var hadAtRoot = vipKey && (vipKey in root);
    d = {};
    root.data = d;
    if (hadAtRoot) {
      d[vipKey] = vip;
      delete root[vipKey];
    }
  }

  if (!vip) {
    vipKey = 'psnl_vip_property';
    vip = {};
    d[vipKey] = vip;
    log('create: no vip node, building ' + vipKey);
  } else {
    log('found: vip node at ' + vipKey);
  }

  // ── 1. 会员属性: 按真实响应结构逐字段补齐 ──────────────────
  vip.expiry = cfg.expiry; // 数字类型, 与服务器一致 (不是字符串)
  vip.vip_type = 'vip'; // 真实值 nonvip → vip
  vip.svip = 1; // 超级会员
  vip.is_super_vip = 1;
  vip.pc_vip = 1;
  vip.grade = 1; // 最高等级
  vip.auto_renewal = false; // 不走自动续费, 避免客户端去查订阅
  vip.in_trial = 0;
  vip.pending = 0;
  vip.inherited_flag = 0;
  vip.nxt_renew_tm = 0;
  vip.ys_first_pay = 0;
  vip.ms_first_pay = 0;
  vip.group1_paid = 1;
  vip.group2_paid = 1;
  if (!vip.initial_tm || vip.initial_tm === '0') vip.initial_tm = String(PURCHASE_DATE);
  if (!vip.renew_method) vip.renew_method = 'appstore';
  if (!vip.last_payment_method) vip.last_payment_method = 'appstore';
  if (!isObj(vip.vip_level_info)) {
    vip.vip_level_info = { create_time: 0, level: 0, score: 0, next_score: 0 };
  }
  vip.vip_level_info.level = 1;
  if (!isObj(vip.level_info)) vip.level_info = {};

  // ── 2. 配额: 改成大值, 避免「额度用尽」弹窗 ────────────────
  // 字符串型与数字型都要处理: 真实响应里两种类型混用。
  // 缺字段时补上, 否则新版本新增的额度项仍是 0, 功能照旧不可用。
  function setQuota(key, val) {
    if (key in d) {
      d[key] = (typeof d[key] === 'string') ? String(val) : val;
      return;
    }
    d[key] = val;
  }

  // 两个 property_id 清单里出现过的全部额度项
  var QUOTA_KEYS = [
    'ocr_balance', 'login_ocr_balance', 'no_login_ocr_balance',
    'pdfword_balance', 'bookmode_balance', 'fax_balance', 'points',
    'trans_count', 'upload_pdf', 'patting_count', 'excel_count',
    'watermarks_count', 'greetcard', 'profile_card_count'
  ];
  for (var qi = 0; qi < QUOTA_KEYS.length; qi++) setQuota(QUOTA_KEYS[qi], cfg.quota);

  // 开关型 (0/1), 不是余额: 置 1 表示可用
  var FLAG_KEYS = [
    'CamScanner_RoadMap', 'CamScanner_RoadMap_Excel', 'removead', 'watchad_vip',
    'CamScanner_ImageRestore', 'CamScanner_DirNum', 'CamScanner_Recolor',
    'CamScanner_Pdfword', 'CamScanner_Erase', 'CamScanner_Demoire', 'CamScanner_CertMode',
    'CamScanner_AIImageFilter', 'CamScanner_Intellect_Erase', 'CamScanner_ADD_Watermarks',
    'CamScanner_SharePdf', 'CamScanner_Bills_Verify', 'CamScanner_Toolbox_Watermark',
    'CamScanner_AI_Doc_Image_Multi_Edit'
  ];
  for (var fi = 0; fi < FLAG_KEYS.length; fi++) d[FLAG_KEYS[fi]] = 1;

  // ── 3. 字符串形态写回: 原字段是字符串就还它字符串 ────────────
  if (vipAsString && vipHolder) vipHolder[vipKey] = JSON.stringify(vip);

  // ── 4. 输出: 清理旧实体头, 长度交给引擎重算 ────────────────
  var out = JSON.stringify(root);
  if (out === body) {
    log('no-change');
    $done({});
    return;
  }

  var DROP = {
    'content-length': 1, 'content-encoding': 1, 'transfer-encoding': 1,
    'connection': 1, 'keep-alive': 1, etag: 1, digest: 1, 'content-md5': 1
  };
  var outHeaders = {};
  var src = ($response && $response.headers) || {};
  for (var h in src) {
    if (!Object.prototype.hasOwnProperty.call(src, h)) continue;
    if (DROP[String(h).toLowerCase()]) continue;
    outHeaders[h] = src[h];
  }

  log('ok: node=' + vipKey + ' expiry=' + cfg.expiry + ' quota=' + cfg.quota + ' ' + body.length + '->' + out.length);
  $done({ body: out, headers: outHeaders });
})();
