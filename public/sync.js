// Sync Manager for handling offline/online synchronization
class SyncManager {
  constructor(firebaseApp, db) {
    this.app = firebaseApp;
    this.localDB = db;
    this.isOnline = navigator.onLine;
    this.syncInProgress = false;
    
    // Initialize sync manager
    this.init();
  }

  async init() {
    // Set up online/offline listeners
    window.addEventListener('online', () => this.handleOnline());
    window.addEventListener('offline', () => this.handleOffline());
    
    // Set initial status
    this.setInitialStatus();
    
    // Initial sync if online
    if (this.isOnline) {
      await this.sync();
    }
    
    // Periodic sync when online
    setInterval(() => {
      if (this.isOnline && !this.syncInProgress) {
        this.sync();
      }
    }, 30000); // Sync every 30 seconds
  }

  handleOnline() {
    this.isOnline = true;
    this.updateConnectionStatus('🟢 Online');
    this.sync();
  }

  handleOffline() {
    this.isOnline = false;
    this.updateConnectionStatus('🔴 Offline');
    this.updateSyncStatus('Offline Mode');
  }

  setInitialStatus() {
    if (this.isOnline) {
      this.updateConnectionStatus('🟢 Online');
      this.updateSyncStatus('Ready');
    } else {
      this.updateConnectionStatus('🔴 Offline');
      this.updateSyncStatus('Offline Mode');
    }
  }

  updateConnectionStatus(status) {
    const statusElement = document.getElementById('connectionStatus');
    if (statusElement) {
      statusElement.textContent = status;
      statusElement.className = status.includes('Offline') ? 'offline' : '';
    }
  }

  updateSyncStatus(status) {
    const syncElement = document.getElementById('syncStatus');
    if (syncElement) {
      syncElement.textContent = status;
      syncElement.className = `sync-status ${status.toLowerCase().replace(' ', '')}`;
    }
  }

  async sync() {
    if (!this.isOnline || this.syncInProgress) return;
    
    this.syncInProgress = true;
    this.updateSyncStatus('Syncing...');
    
    try {
      // 1. Download latest data from Firebase
      await this.downloadFromFirebase();
      
      // 2. Upload local changes to Firebase
      await this.uploadToFirebase();
      
      // 3. Clear sync queue
      await this.clearSyncQueue();
      
      this.updateSyncStatus('Synced');
    } catch (error) {
      console.error('Sync failed:', error);
      this.updateSyncStatus('Sync Failed');
    } finally {
      this.syncInProgress = false;
    }
  }

  async downloadFromFirebase() {
    const { getFirestore, collection, getDocs, query, orderBy } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
    const db = getFirestore(this.app);
    
    const lessonsQuery = query(collection(db, "lessons"), orderBy("date", "asc"));
    const querySnapshot = await getDocs(lessonsQuery);
    
    const firebaseLessons = [];
    querySnapshot.forEach((doc) => {
      firebaseLessons.push({
        id: doc.id,
        ...doc.data(),
        syncStatus: 'synced',
        firebaseId: doc.id
      });
    });
    
    // Update local database with Firebase data
    const localLessons = await this.localDB.getAllLessons();
    
    for (const firebaseLesson of firebaseLessons) {
      const localLesson = localLessons.find(l => l.firebaseId === firebaseLesson.firebaseId);
      
      if (!localLesson || localLesson.syncStatus === 'pending') {
        // Only update if local version isn't pending changes
        if (!localLesson) {
          await this.localDB.addLesson(firebaseLesson);
        } else {
          await this.localDB.updateLesson(localLesson.id, firebaseLesson);
        }
      }
    }
  }

  async uploadToFirebase() {
    const { getFirestore, collection, addDoc, doc, updateDoc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
    const db = getFirestore(this.app);
    
    const syncQueue = await this.localDB.getSyncQueue();
    const pendingLessons = (await this.localDB.getAllLessons()).filter(l => l.syncStatus === 'pending');
    
    // Upload new lessons
    for (const lesson of pendingLessons) {
      if (!lesson.firebaseId) {
        try {
          const docRef = await addDoc(collection(db, "lessons"), {
            date: lesson.date,
            day: lesson.day,
            class: lesson.class,
            description: lesson.description,
            homework: lesson.homework
          });
          
          await this.localDB.markAsSynced(lesson.id, docRef.id);
          await this.localDB.addToSyncQueue('add', { ...lesson, firebaseId: docRef.id });
        } catch (error) {
          console.error('Failed to upload lesson:', error);
          await this.localDB.addToSyncQueue('add', lesson);
        }
      } else {
        try {
          const lessonRef = doc(db, "lessons", lesson.firebaseId);
          await updateDoc(lessonRef, {
            date: lesson.date,
            day: lesson.day,
            class: lesson.class,
            description: lesson.description,
            homework: lesson.homework
          });
          
          await this.localDB.markAsSynced(lesson.id, lesson.firebaseId);
          await this.localDB.addToSyncQueue('update', lesson);
        } catch (error) {
          console.error('Failed to update lesson:', error);
          await this.localDB.addToSyncQueue('update', lesson);
        }
      }
    }
    
    // Process sync queue
    for (const syncItem of syncQueue) {
      try {
        switch (syncItem.operation) {
          case 'add':
            if (!syncItem.data.firebaseId) {
              const docRef = await addDoc(collection(db, "lessons"), {
                date: syncItem.data.date,
                day: syncItem.data.day,
                class: syncItem.data.class,
                description: syncItem.data.description,
                homework: syncItem.data.homework
              });
              await this.localDB.clearSyncQueueItem(syncItem.id);
            }
            break;
          case 'update':
            if (syncItem.data.firebaseId) {
              const lessonRef = doc(db, "lessons", syncItem.data.firebaseId);
              await updateDoc(lessonRef, {
                date: syncItem.data.date,
                day: syncItem.data.day,
                class: syncItem.data.class,
                description: syncItem.data.description,
                homework: syncItem.data.homework
              });
              await this.localDB.clearSyncQueueItem(syncItem.id);
            }
            break;
          case 'delete':
            if (syncItem.data.firebaseId) {
              await deleteDoc(doc(db, "lessons", syncItem.data.firebaseId));
              await this.localDB.clearSyncQueueItem(syncItem.id);
            }
            break;
        }
      } catch (error) {
        console.error('Failed to sync operation:', error);
      }
    }
  }

  async clearSyncQueue() {
    // This is handled in uploadToFirebase
  }

  async addLesson(lesson) {
    // Generate a consistent uniqueId for this lesson
    const uniqueId = Date.now().toString();
    
    // Check if a similar lesson already exists (based on content)
    const allLessons = await this.localDB.getAllLessons();
    const existingLesson = allLessons.find(l => 
      l.date === lesson.date && 
      l.class === lesson.class && 
      l.description === lesson.description && 
      l.homework === lesson.homework
    );
    
    // If a similar lesson exists, update it instead of creating a new one
    if (existingLesson) {
      console.log('Similar lesson found, updating instead of creating new');
      return this.updateLesson(existingLesson.id, lesson);
    }
    
    if (this.isOnline) {
      try {
        const { getFirestore, collection, addDoc } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
        const db = getFirestore(this.app);
        const docRef = await addDoc(collection(db, "lessons"), lesson);
        
        const lessonWithId = {
          ...lesson,
          id: uniqueId,
          firebaseId: docRef.id,
          syncStatus: 'synced'
        };
        
        // Add as a new lesson
        await this.localDB.addLesson(lessonWithId);
        return lessonWithId;
      } catch (error) {
        console.error('Failed to add lesson online:', error);
        return await this.addLessonOffline(lesson, uniqueId);
      }
    } else {
      return await this.addLessonOffline(lesson, uniqueId);
    }
  }

  async addLessonOffline(lesson, uniqueId) {
    const lessonWithId = {
      ...lesson,
      id: uniqueId || Date.now().toString(),
      syncStatus: 'pending'
    };
    
    await this.localDB.addLesson(lessonWithId);
    await this.localDB.addToSyncQueue('add', lessonWithId);
    this.updateSyncStatus('Pending Sync');
    
    return lessonWithId;
  }

  async updateLesson(id, updates) {
    if (this.isOnline) {
      try {
        const { getFirestore, doc, updateDoc } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
        const db = getFirestore(this.app);
        const lesson = await this.localDB.getAllLessons().then(lessons => 
          lessons.find(l => l.id === id)
        );
        
        if (lesson && lesson.firebaseId) {
          const lessonRef = doc(db, "lessons", lesson.firebaseId);
          await updateDoc(lessonRef, updates);
          
          await this.localDB.updateLesson(id, { ...updates, syncStatus: 'synced' });
          return;
        }
      } catch (error) {
        console.error('Failed to update lesson online:', error);
      }
    }
    
    // Offline or failed online update
    await this.localDB.updateLesson(id, updates);
    await this.localDB.addToSyncQueue('update', { id, ...updates });
    this.updateSyncStatus('Pending Sync');
  }

  async deleteLesson(id) {
    if (this.isOnline) {
      try {
        const { getFirestore, doc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
        const db = getFirestore(this.app);
        const lesson = await this.localDB.getAllLessons().then(lessons => 
          lessons.find(l => l.id === id)
        );
        
        if (lesson && lesson.firebaseId) {
          await deleteDoc(doc(db, "lessons", lesson.firebaseId));
          await this.localDB.deleteLesson(id);
          return;
        }
      } catch (error) {
        console.error('Failed to delete lesson online:', error);
      }
    }
    
    // Offline or failed online delete
    const lesson = await this.localDB.getAllLessons().then(lessons => 
      lessons.find(l => l.id === id)
    );
    
    await this.localDB.deleteLesson(id);
    if (lesson) {
      await this.localDB.addToSyncQueue('delete', lesson);
    }
    this.updateSyncStatus('Pending Sync');
  }
}

// Export for use in main app
window.SyncManager = SyncManager;
