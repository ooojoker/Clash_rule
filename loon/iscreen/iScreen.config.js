/**
 * iScreen 配置解锁脚本（覆盖 /configs 与 /configs2/default）
 * 适用：Loon 响应脚本（http-response）
 *
 * 保留原始响应结构与未知字段，只覆盖会员/广告/弹窗相关开关。
 * v2 相对 v1 新增：关闭 IAP 会员弹窗（iapVipPopupEnable 等）与首页/组件广告位开关。
 */
(function () {
  "use strict";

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

  if (!json || typeof json !== "object") {
    $done({});
    return;
  }

  var data = json.data;
  if (!data || typeof data !== "object") {
    data = {};
    json.data = data;
  }

  // —— 去广告 ——
  data.FeedBanner = "3333";
  data.IsandBannerAd = 0;
  data.noAds = 1;
  data.main_pop_ad_interval = 0;
  data.launchAd = 0;
  data.FeedAd = 0;
  data.BannerAd = 0;
  data.rewardAd = 0;
  data.ThemeFeedAd = 4;
  data.showOurApp = 1;
  data.review_pop_interval = 300;
  data.SplashInter = 300;
  data.indexAdShowRate = 0;
  data.WidgetviewAD = 0;

  // —— 会员与弹窗 ——
  data.vipPopupType = 3;
  data.ai_painting = 1;
  data.ai_painting_wp = 1;
  data.lockscreen_noVip = "0,1";
  data.pic_lock_count = 50;
  data.Hudong_Interval = 900;
  data.showRing = 1;
  data.activityUpdateTime = 1687959242;
  data.lang = "zh";
  data.country = "cn";
  // 关闭 IAP 购买弹窗/挽留弹窗
  data.iapVipPopupEnable = 0;
  data.iapVipPopupInterval = 999999999;
  data.iapRetainPopupInterval = 999999999;
  data.ShowVipClaimViewInterval = 999999999;
  data.iapPageOpenCountLimit = 0;
  data.bottomFloatingIAP = 0;

  // 兼容把会员状态直接写在 data 里的版本：只改类型安全的布尔/数字字段
  ["isVip", "is_vip", "vip", "isVIP", "svip"].forEach(function (key) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      var value = data[key];
      if (typeof value === "boolean") {
        data[key] = true;
      } else if (typeof value === "number") {
        data[key] = 1;
      }
    }
  });

  // 状态码沿用原响应，缺失时补齐
  if (typeof json.status === "undefined") {
    json.status = 0;
  }
  if (typeof json.ab === "undefined") {
    json.ab = 0;
  }

  $done({ body: JSON.stringify(json) });
})();
