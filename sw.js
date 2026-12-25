/* 홈 화면 앱 + 앱 알림(웹 푸시)용 서비스 워커. 화면은 저장하지 않고 항상 네트워크에서 받아요 (예전 화면이 남지 않게). v20261225f */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
/* 알림 받기: 서버가 보낸 { title, body, tag, url } */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: '샘이 깊은 국어', body: e.data ? e.data.text() : '' }; }
  const show = self.registration.showNotification(d.title || '샘이 깊은 국어', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'ko', data: { url: d.url || '#home' }
  });
  /* 받음 확인: 휴대폰에 도착해 알림을 띄웠다고 서버에 알려요 (관리 › 기기 목록에 '받음'으로 보여요) */
  const ack = d.a && /^https:\/\//.test(d.u || '') ? fetch(d.u, { method: 'POST', body: JSON.stringify({ action: 'pushAck', a: d.a }) }).catch(() => {}) : null;
  e.waitUntil(Promise.all([show, ack]));
});
/* 알림을 누르면: 로그인 없이 그 내용만 보이는 화면(#n/공지, #msg)으로 바로 */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('index.html' + (e.notification.data && e.notification.data.url || '#home'), self.registration.scope).href;
  e.waitUntil((async () => {
    const L = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of L) { if (c.url.startsWith(self.registration.scope) && 'focus' in c) { try { const n = await c.navigate(url); if (n) return n.focus(); } catch (x) {} } }
    return self.clients.openWindow(url);
  })());
});
