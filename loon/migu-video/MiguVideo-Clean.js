// 咪咕视频 界面净化（响应改写）- 替代 Stash 里的 4 条 response-jq
// 注意：Stash 的 .body 指返回 JSON 里的 body 字段，所以要改 obj.body，不是 obj 本身
// 推荐流清空 / 搜索热词清空 / 底栏只留首页、体育、我的 / 个人中心推广清空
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
  if (/recommend-dynamic\/dataSource\/v\d+\/recommend/.test(url)) {
    if (b) {
      b.data = [];
      if (Array.isArray(b.components)) b.components = [];
    }
  } else if (/\/search\/hotword/.test(url)) {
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
