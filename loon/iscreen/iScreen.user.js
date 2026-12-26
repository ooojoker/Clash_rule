/**
 * iScreen 会员状态脚本（覆盖 /user/info 与 /user/infos）
 * 适用：Loon 响应脚本（http-response）
 *
 * 抓包显示 /user/infos（复数）与 /user/info 返回结构可能不同，
 * 因此这里不再假设固定路径，而是递归遍历整棵响应 JSON：
 * 凡是带 vip / vip_type / vip_expire 字段的对象，一律改成已开通。
 */
(function () {
  "use strict";

  var VIP_EXPIRE = 2013017600; // 2033-10-09，远大于当前时间
  var changed = 0;

  function mark(node) {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) mark(node[i]);
      return;
    }

    var hasVip = Object.prototype.hasOwnProperty.call(node, "vip");
    var hasExpire = Object.prototype.hasOwnProperty.call(node, "vip_expire");
    var hasType = Object.prototype.hasOwnProperty.call(node, "vip_type");

    if (hasVip || hasExpire || hasType) {
      node.vip = 1;
      node.vip_type = hasType && Number(node.vip_type) > 0 ? Number(node.vip_type) : 1;
      node.vip_expire = VIP_EXPIRE;
      if (Object.prototype.hasOwnProperty.call(node, "open_diy_theme")) {
        node.open_diy_theme = 1;
      }
      changed++;
    }

    // 兼容布尔/数字型别的会员别名字段
    ["isVip", "is_vip", "isVIP", "svip"].forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(node, key)) {
        if (typeof node[key] === "boolean") node[key] = true;
        else if (typeof node[key] === "number") node[key] = 1;
      }
    });

    for (var key in node) {
      if (Object.prototype.hasOwnProperty.call(node, key) && node[key] && typeof node[key] === "object") {
        mark(node[key]);
      }
    }
  }

  var raw = $response && $response.body;
  if (!raw || typeof raw !== "string") {
    $done({});
    return;
  }

  var json;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    $done({});
    return;
  }

  mark(json);
  $done({ body: JSON.stringify(json) });
})();
