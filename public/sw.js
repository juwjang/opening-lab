// 설치형 앱과 오프라인 사용을 위한 서비스 워커예요.
// vite.config.ts가 빌드 때 아래 두 자리표시를 dist의 내용 해시와 파일 목록으로 바꿔요.
const CACHE = "opening-lab-__VERSION__";
const FONTS = "opening-lab-fonts";
const FILES = ["__FILES__"];

self.addEventListener("install", (event) => {
  // cache: "reload": 브라우저의 HTTP 캐시(GitHub Pages는 10분)에 남은 예전 파일이 새 버전에 섞이지 않게 서버에서 새로 받아요.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  // github.io는 다른 프로젝트와 저장 공간을 같이 쓰므로 이 앱의 예전 캐시만 지워요.
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith("opening-lab-") && key !== CACHE && key !== FONTS).map((key) => caches.delete(key)),
  )));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const font = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (request.method !== "GET" || (url.origin !== location.origin && !font)) return;

  if (request.mode === "navigate") {
    // 온라인이면 항상 최신 index.html을 받아서 배포 직후에도 옛 화면이 남지 않아요.
    // shortcut: 연결이 아주 느리면 저장본으로 넘어가지 않고 기다려요, 불편하면 시간 제한을 추가.
    event.respondWith(fetch(request).catch(() => caches.match("index.html")));
    return;
  }

  // ignoreVary: 서버가 Vary: Origin을 붙이면 미리 저장한 파일이 스크립트 요청과 짝이 맞지 않아 오프라인에서 못 찾아요.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request).then((response) => {
    if (font && (response.ok || response.type === "opaque")) {
      const copy = response.clone();
      event.waitUntil(caches.open(FONTS).then((cache) => cache.put(request, copy)));
    }
    return response;
  })));
});
