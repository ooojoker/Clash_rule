// 咪咕视频 界面净化（响应改写）- Stash 版
// 修复 2026-12-27：删掉了 recommend-dynamic 清空推荐流那一段。
// 原因：首页就是推荐流，旧版把 b.data / b.components 置空，首页直接空白。
// 现在推荐流原样放行，首页恢复正常；推荐流里的广告位由 url-rewrite 拦
// 专门的广告请求（request/sdk、deliver/site/batchMatch）挡掉。
// 如需只滤推荐流里的广告卡片、不动正常视频，需先抓一次 recommend-dynamic
// 的原始正文确认广告字段，再加过滤逻辑。
// 保留：搜索热词清空 / 底栏只留首页、体育、我的 / 个人中心推广清空
(function () {
  var url = $request.url;
  var raw = $response.body;
  var bodyText;
  try {
    if (typeof raw === "string") {
      bodyText = raw;
    } else if (raw && typeof TextDecoder !== "undefined") {
      bodyText = new TextDecoder("utf-8").decode(raw);
    } else {
      bodyText = String(raw);
    }
  } catch (e) {
    $done({});
    return;
  }
  var obj;
  try {
    obj = JSON.parse(bodyText);
  } catch (e) {
    $done({});
    return;
  }
  var b = (obj && typeof obj.body === "object" && obj.body !== null) ? obj.body : null;
  if (/\/search\/hotword/.test(url)) {
    $done({ body: JSON.stringify({}) });
    return;
  } else if (/navigation-list\/miguvideo\/ios/.test(url)) {
    var keep = ["首页", "体育", "我的"];
    if (b && Array.isArray(b.list)) {
      b.list.forEach(function (item) {
        if (item && typeof item === "object") {
          item.byVersion = 0;
          if (item.bottomBar && Array.isArray(item.bottomBar.buttonConfigs)) {
            item.bottomBar.buttonConfigs = item.bottomBar.buttonConfigs.filter(function (c) {
              return c && c.defaultbar && keep.indexOf(c.defaultbar.displayText || "") !== -1;
            });
          }
        }
      });
    }
  } else if (/\/display\/v\d+\/static\/PERSONAL_CENTER/.test(url)) {
    if (b && b.hasOwnProperty("data") && b.data != null) b.data = {};
  } else {
    $done({});
    return;
  }
  $done({ body: JSON.stringify(obj) });
})();
