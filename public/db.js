// IndexedDB wrapper for offline storage
class LessonDB {
  constructor() {
    this.dbName = 'LessonPlanDB';
    this.version = 1;
    this.db = null;
  }

  // Initialize database
  async init() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB is not supported in this browser'));
        return;
      }
      
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => {
        console.error('IndexedDB error:', request.error);
        reject(request.error);
      };
      
      request.onsuccess = () => {
        this.db = request.result;
        console.log('IndexedDB opened successfully');
        resolve(this.db);
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // Create lessons store
        if (!db.objectStoreNames.contains('lessons')) {
          const lessonsStore = db.createObjectStore('lessons', { keyPath: 'id' });
          lessonsStore.createIndex('date', 'date', { unique: false });
          lessonsStore.createIndex('syncStatus', 'syncStatus', { unique: false });
        }
        
        // Create sync queue store
        if (!db.objectStoreNames.contains('syncQueue')) {
          const syncStore = db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
          syncStore.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
    });
  }

  // Add lesson to local database
  async addLesson(lesson) {
    const transaction = this.db.transaction(['lessons'], 'readwrite');
    const store = transaction.objectStore('lessons');
    
    const lessonWithSync = {
      ...lesson,
      syncStatus: 'pending',
      localId: Date.now().toString()
    };
    
    return new Promise((resolve, reject) => {
      const request = store.add(lessonWithSync);
      request.onsuccess = () => resolve(lessonWithSync);
      request.onerror = () => reject(request.error);
    });
  }

  // Get all lessons (sorted by date ascending using index)
  async getAllLessons() {
    const transaction = this.db.transaction(['lessons'], 'readonly');
    const store = transaction.objectStore('lessons');
    const dateIndex = store.index('date');
    
    return new Promise((resolve, reject) => {
      const lessons = [];
      // Open a cursor on the date index to ensure natural ascending order
      const request = dateIndex.openCursor();
      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          lessons.push(cursor.value);
          cursor.continue();
        } else {
          resolve(lessons);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  // Update lesson
  async updateLesson(id, updates) {
    const transaction = this.db.transaction(['lessons'], 'readwrite');
    const store = transaction.objectStore('lessons');
    
    return new Promise((resolve, reject) => {
      const getRequest = store.get(id);
      getRequest.onsuccess = () => {
        const lesson = getRequest.result;
        if (lesson) {
          const updatedLesson = { ...lesson, ...updates, syncStatus: 'pending' };
          const putRequest = store.put(updatedLesson);
          putRequest.onsuccess = () => resolve(updatedLesson);
          putRequest.onerror = () => reject(putRequest.error);
        } else {
          reject(new Error('Lesson not found'));
        }
      };
      getRequest.onerror = () => reject(getRequest.error);
    });
  }

  // Delete lesson
  async deleteLesson(id) {
    const transaction = this.db.transaction(['lessons'], 'readwrite');
    const store = transaction.objectStore('lessons');
    
    return new Promise((resolve, reject) => {
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // Add to sync queue
  async addToSyncQueue(operation, data) {
    const transaction = this.db.transaction(['syncQueue'], 'readwrite');
    const store = transaction.objectStore('syncQueue');
    
    const syncItem = {
      operation,
      data,
      timestamp: Date.now()
    };
    
    return new Promise((resolve, reject) => {
      const request = store.add(syncItem);
      request.onsuccess = () => resolve(syncItem);
      request.onerror = () => reject(request.error);
    });
  }

  // Get sync queue
  async getSyncQueue() {
    const transaction = this.db.transaction(['syncQueue'], 'readonly');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Clear sync queue item
  async clearSyncQueueItem(id) {
    const transaction = this.db.transaction(['syncQueue'], 'readwrite');
    const store = transaction.objectStore('syncQueue');
    
    return new Promise((resolve, reject) => {
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // Mark lesson as synced
  async markAsSynced(id, firebaseId) {
    const transaction = this.db.transaction(['lessons'], 'readwrite');
    const store = transaction.objectStore('lessons');
    
    return new Promise((resolve, reject) => {
      const getRequest = store.get(id);
      getRequest.onsuccess = () => {
        const lesson = getRequest.result;
        if (lesson) {
          const updatedLesson = { 
            ...lesson, 
            syncStatus: 'synced', 
            firebaseId: firebaseId 
          };
          const putRequest = store.put(updatedLesson);
          putRequest.onsuccess = () => resolve(updatedLesson);
          putRequest.onerror = () => reject(putRequest.error);
        } else {
          reject(new Error('Lesson not found'));
        }
      };
      getRequest.onerror = () => reject(getRequest.error);
    });
  }
}

// Export for use in main app
window.LessonDB = LessonDB;
