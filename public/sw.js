// Service Worker for LessonPlan App
const CACHE_NAME = 'lessonplan-v1.3';
const urlsToCache = [
  './',
  './index.html',
  './view.html',
  // './app.js', // Temporarily exclude from cache for development
  // './view.js', // Temporarily exclude from cache for development
  './style.css',
  './logo.png',
  './db.js',
  './sync.js'
];

// External URLs to cache (these might fail, so we'll handle them separately)
const externalUrlsToCache = [
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js'
];

// Install event - cache resources
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Opened cache');
        
        // Cache local files first
        return cache.addAll(urlsToCache).catch(error => {
          console.log('Failed to cache some local resources:', error);
          // Continue with partial caching
        }).then(() => {
          // Try to cache external files separately
          return Promise.allSettled(
            externalUrlsToCache.map(url => 
              cache.add(url).catch(error => {
                console.log('Failed to cache external resource:', url, error);
                return null;
              })
            )
          );
        });
      })
  );
  // Skip waiting to activate the new service worker immediately
  self.skipWaiting();
});

// Fetch event - serve from cache when offline
self.addEventListener('fetch', event => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Return cached version if available
        if (response) {
          return response;
        }
        
        // Try to fetch from network with error handling
        return fetch(event.request).catch(error => {
          console.log('Fetch failed for:', event.request.url, error);
          
          // For navigation requests, return a fallback page
          if (event.request.destination === 'document') {
            return caches.match('./index.html');
          }
          
          // For manifest requests, return a basic manifest
          if (event.request.url.includes('manifest.json')) {
            return new Response(JSON.stringify({
              name: "Lesson Plan App",
              short_name: "LessonPlan",
              start_url: "./",
              display: "standalone"
            }), {
              headers: { 'Content-Type': 'application/json' }
            });
          }
          
          // For other requests, return a 404-like response
          return new Response('Resource not found', {
            status: 404,
            statusText: 'Not Found'
          });
        });
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      // Take control of all clients immediately
      return self.clients.claim();
    })
  );
});
