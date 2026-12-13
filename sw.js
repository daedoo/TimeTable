/* 홈 화면 앱 설치용 서비스 워커. 아무것도 저장하지 않고 항상 네트워크에서 받아요 (예전 화면이 남지 않게). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
