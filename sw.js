// Service Worker：把時鐘需要的檔案存起來，沒有網路時也能打開（天氣資料除外）
// 改了檔案後把 CACHE 的版本號加一，使用者下次打開就會換成新的
const CACHE = "clock-v2";
const FILES = [
    "./",
    "./index.html",
    "./時鐘.html",
    "./background.webp",
    "./manifest.webmanifest",
    "./icons/icon-180.png",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "./icons/icon-maskable-512.png"
];

self.addEventListener("install", e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// 刪掉舊版本的快取
self.addEventListener("activate", e => {
    e.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

// 點系統通知（倒數、鬧鐘）：回到已經開著的時鐘；沒開著就打開一個
self.addEventListener("notificationclick", e => {
    e.notification.close();
    e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
        const open = list.find(c => "focus" in c);
        return open ? open.focus() : self.clients.openWindow("./時鐘.html");
    }));
});

// 網頁本身：先連網拿最新的（改了程式重新整理馬上看得到），沒網路才用存起來的
// 圖片、圖示：先拿快取裡的（打開比較快、離線也能用），同時在背景抓新版存起來
// 其他網站（Open-Meteo 天氣）：不經過快取，照常連網
self.addEventListener("fetch", e => {
    const url = new URL(e.request.url);
    if (e.request.method !== "GET" || url.origin !== location.origin) return;
    if (e.request.mode === "navigate") {
        e.respondWith(fetch(e.request).then(res => {
            if (res.ok) {
                const copy = res.clone();
                e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
            }
            return res;
        }).catch(() => caches.match(e.request, { ignoreSearch: true })));
        return;
    }
    e.respondWith(caches.open(CACHE).then(async cache => {
        const cached = await cache.match(e.request, { ignoreSearch: true });
        const fresh = fetch(e.request).then(res => {
            if (res.ok) cache.put(e.request, res.clone());
            return res;
        }).catch(() => cached);
        e.waitUntil(fresh.catch(() => {})); // 背景更新做完之前，不要讓 Service Worker 被關掉
        return cached || fresh;
    }));
});
