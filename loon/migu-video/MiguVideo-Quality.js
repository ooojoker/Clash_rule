// 咪咕视频 画质参数（只改播放地址，不动账号）
// 只给 playurl 加 4K/杜比/H265 参数，不塞任何别人的 Token/Cookie，自己的登录和收藏不受影响
function setQ(u, k, v) {
  var re = new RegExp("([?&]" + k + "=)[^&]*", "i");
  if (re.test(u)) return u.replace(re, "$1" + v);
  return u + (u.indexOf("?") >= 0 ? "&" : "?") + k + "=" + v;
}

var url = $request.url;
if (/play(-pre)?\.miguvideo\.com\/playurl\//.test(url)) {
  url = setQ(url, "rateType", "4");
  url = setQ(url, "4kDifinition", "true");
  url = setQ(url, "4kvivid", "true");
  url = setQ(url, "2Kvivid", "true");
  url = setQ(url, "super4k", "true");
  url = setQ(url, "superPlay", "1");
  url = setQ(url, "h265", "true");
  url = setQ(url, "h265N", "true");
  url = setQ(url, "xh265", "true");
  url = setQ(url, "dolby", "true");
  url = setQ(url, "vivid", "2");
  url = setQ(url, "needDrm", "1");
  url = setQ(url, "drm", "true");
  url = setQ(url, "drmN2", "1");
}
$done({ url: url });
