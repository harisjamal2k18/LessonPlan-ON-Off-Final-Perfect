// Cache bust: v1.2 - Fixed duplicate event listeners issue with button cloning
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";

// Helper function to format date from YYYY-MM-DD to DD-MM-YY
function formatDateForDisplay(dateString) {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-');
  return `${day}-${month}-${year.slice(-2)}`;
}


// ✅ Your Firebase config here
const firebaseConfig = {
  apiKey: "AIzaSyDW-HzUPk1xRxm1_EkMl_Qt0q8Vagux9aQ",
  authDomain: "lessonplan-109d1.firebaseapp.com",
  databaseURL: "https://lessonplan-109d1-default-rtdb.firebaseio.com",
  projectId: "lessonplan-109d1",
  storageBucket: "lessonplan-109d1.firebasestorage.app",
  messagingSenderId: "280326343591",
  appId: "1:280326343591:web:0dcbb50f1a5d65a8900482"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize local database and sync manager
let localDB;
let syncManager;
let appInitialized = false;

// Initialize app components
async function initApp() {
  try {
    console.log('Initializing app...');
    
    // Wait a bit to ensure DOM is fully loaded
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Initialize DOM elements first
    console.log('Initializing DOM elements...');
    initDOMElements();
    console.log('DOM elements initialized successfully');
    
    // Initialize IndexedDB
    console.log('Initializing IndexedDB...');
    localDB = new LessonDB();
    await localDB.init();
    console.log('IndexedDB initialized successfully');
    
    // Initialize sync manager
    console.log('Initializing sync manager...');
    try {
      syncManager = new SyncManager(app, localDB);
      console.log('Sync manager initialized successfully');
    } catch (syncError) {
      console.warn('Sync manager initialization failed, continuing without sync:', syncError);
      // Continue without sync manager - app will work in offline-only mode
      syncManager = null;
    }
    
    // Register service worker (non-blocking)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js')
        .then(registration => console.log('Service Worker registered successfully'))
        .catch(error => console.log('Service Worker registration failed:', error));
    } else {
      console.log('Service Worker not supported');
    }
    
    // Setup event listeners
    console.log('Setting up event listeners...');
    setupEventListeners();
    console.log('Event listeners set up successfully');
    
    // Load initial data
    console.log('Loading initial data...');
    await loadLessons();
    
    // Mark app as initialized
    appInitialized = true;
    console.log('App initialized successfully!');
    
  } catch (error) {
    console.error('Failed to initialize app:', error);
    console.error('Error details:', error.stack);
    alert(`Failed to initialize app: ${error.message}. Please refresh the page.`);
  }
}

// DOM Elements - will be initialized after DOM is loaded
let addBtn, searchBtn, tableBody, dateInput, dayInput, prevWeekBtn, nextWeekBtn;

// Initialize DOM elements
function initDOMElements() {
  addBtn = document.getElementById("addBtn");
  searchBtn = document.getElementById("searchBtn");
  tableBody = document.getElementById("lessonTable");
  dateInput = document.getElementById("date");
  dayInput = document.getElementById("day");
  prevWeekBtn = document.getElementById("prevWeekBtn");
  nextWeekBtn = document.getElementById("nextWeekBtn");
  
  console.log('DOM elements found:', {
    addBtn: !!addBtn,
    searchBtn: !!searchBtn,
    tableBody: !!tableBody,
    dateInput: !!dateInput,
    dayInput: !!dayInput,
    prevWeekBtn: !!prevWeekBtn,
    nextWeekBtn: !!nextWeekBtn
  });
  
  // Check for critical elements only
  if (!addBtn || !searchBtn || !tableBody) {
    const missing = [];
    if (!addBtn) missing.push('addBtn');
    if (!searchBtn) missing.push('searchBtn');
    if (!tableBody) missing.push('lessonTable');
    throw new Error(`Critical DOM elements not found: ${missing.join(', ')}`);
  }
  
  // Warn about missing optional elements
  const missing = [];
  if (!dateInput) missing.push('date');
  if (!dayInput) missing.push('day');
  if (!prevWeekBtn) missing.push('prevWeekBtn');
  if (!nextWeekBtn) missing.push('nextWeekBtn');
  
  if (missing.length > 0) {
    console.warn('Some optional DOM elements not found:', missing.join(', '));
  }
}

let editId = null;
let searchMode = false; // Track if we're in search mode
let eventListenersSetup = false; // Track if event listeners have been set up
// 🧭 Remember last viewed week using localStorage
let savedWeek = localStorage.getItem("currentWeekStart");
let currentWeekStart = savedWeek ? new Date(savedWeek) : getStartOfWeek(new Date());

// Setup all event listeners
function setupEventListeners() {
  // Prevent duplicate event listener setup
  if (eventListenersSetup) {
    console.log('Event listeners already set up, skipping...');
    return;
  }
  
  console.log('Setting up event listeners...');
  
  // 📅 Update Day when Date selected
  if (dateInput) {
    dateInput.addEventListener("change", () => {
      const dateValue = new Date(dateInput.value);
      if (!isNaN(dateValue)) {
        const options = { weekday: "long" };
        const dayName = dateValue.toLocaleDateString("en-US", options);
        if (dayInput) dayInput.value = dayName;
      } else {
        if (dayInput) dayInput.value = "";
      }
    });
  }

  // ➕ Add or Update Lesson (remove existing listener first)
  // Clone the button to remove all existing event listeners
  const newAddBtn = addBtn.cloneNode(true);
  addBtn.parentNode.replaceChild(newAddBtn, addBtn);
  // Update the reference to the new button
  window.addBtn = newAddBtn;
  
  newAddBtn.addEventListener("click", async () => {
    console.log("Add button clicked - event listener triggered");
    if (!appInitialized || !localDB) {
      alert("App not initialized yet. Please wait...");
      return;
    }

    const date = document.getElementById("date").value;
    const day = document.getElementById("day").value;
    const className = document.getElementById("class").value;
    const description = document.getElementById("description").value;
    const homework = document.getElementById("homework").value;

    if (!date || !day || !className || !description || !homework) {
      alert("Please fill all fields.");
      return;
    }

    try {
      if (editId) {
        if (syncManager) {
          await syncManager.updateLesson(editId, { date, day, class: className, description, homework });
        } else {
          await localDB.updateLesson(editId, { date, day, class: className, description, homework });
        }
        editId = null;
        newAddBtn.textContent = "Add Lesson";
        alert("Lesson updated successfully!");
      } else {
        const lesson = { date, day, class: className, description, homework };
        if (syncManager) {
          await syncManager.addLesson(lesson);
        } else {
          await localDB.addLesson({ ...lesson, id: Date.now().toString(), syncStatus: 'pending' });
        }
        alert("Lesson added successfully!");
      }

      clearForm();
      loadLessons();
    } catch (error) {
      console.error('Failed to save lesson:', error);
      alert("Failed to save lesson. Please try again.");
    }
  });

  // 🔍 Search functionality
  if (searchBtn) {
    searchBtn.addEventListener("click", () => {
      const searchDate = dateInput ? dateInput.value : "";
      if (!searchDate) {
        alert("Please select a date to search for lessons.");
        return;
      }
      
      searchMode = true;
      loadLessons(searchDate);
    });
  }

  // 🧭 Week Navigation
  if (prevWeekBtn) {
    prevWeekBtn.addEventListener("click", () => {
      searchMode = false; // Exit search mode when navigating weeks
      currentWeekStart.setDate(currentWeekStart.getDate() - 7);
      localStorage.setItem("currentWeekStart", currentWeekStart.toISOString());
      loadLessons();
    });
  }

  if (nextWeekBtn) {
    nextWeekBtn.addEventListener("click", () => {
      searchMode = false; // Exit search mode when navigating weeks
      currentWeekStart.setDate(currentWeekStart.getDate() + 7);
      localStorage.setItem("currentWeekStart", currentWeekStart.toISOString());
      loadLessons();
    });
  }
  
  // Mark event listeners as set up
  eventListenersSetup = true;
  console.log('Event listeners setup completed');
}


// 🗓️ Helper: Get start of a week (Monday)
function getStartOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sunday, 1 = Monday
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

// 🧮 Helper: Get end of a week (Sunday)
function getEndOfWeek(date) {
  const start = getStartOfWeek(date);
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
}


// 📖 Load lessons for current week or search by date
async function loadLessons(searchDate = null) {
  if (!localDB) {
    console.error('Local database not initialized');
    return;
  }

  // Clear the table body completely before adding new entries
  tableBody.innerHTML = "";
  const allLessons = await localDB.getAllLessons();
  
  // Deduplicate lessons by content first (not just by ID)
  // This helps prevent duplicates that might have different IDs but same content
  const contentMap = new Map();
  allLessons.forEach(lesson => {
    // Create a content key based on date, class, description, and homework
    const contentKey = `${lesson.date}-${lesson.class}-${lesson.description}-${lesson.homework}`;
    // Keep the most recently added lesson (assuming higher ID = more recent)
    if (!contentMap.has(contentKey) || parseInt(lesson.id) > parseInt(contentMap.get(contentKey).id)) {
      contentMap.set(contentKey, lesson);
    }
  });
  
  // Convert to array of unique lessons by content
  const uniqueByContent = Array.from(contentMap.values());
  
  let index = 1;
  let hasResults = false;

  if (searchDate) {
    // Search mode - show lessons for specific date
    document.getElementById("currentWeekLabel").textContent =
      `Search Results for: ${new Date(searchDate).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      })}`;

    // Filter and sort lessons for the specific date
    // First, deduplicate lessons by using a Map with ID as key
    const uniqueLessons = new Map();
    uniqueByContent.filter(lesson => lesson.date === searchDate).forEach(lesson => {
      uniqueLessons.set(lesson.id, lesson);
    });

    // Convert back to array and sort
    const filteredLessons = Array.from(uniqueLessons.values());
    filteredLessons.sort((a, b) => {
      // Lexicographic compare on YYYY-MM-DD avoids timezone differences
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.class.localeCompare(b.class);
    });

    filteredLessons.forEach((lesson) => {
      hasResults = true;
      const row = document.createElement("tr");
      const syncIcon = lesson.syncStatus === 'pending' ? ' ⏳' : '';
      row.innerHTML = `
        <td>${index++}</td>
        <td>${formatDateForDisplay(lesson.date)}</td>
        <td>${lesson.day}</td>
        <td>${lesson.class}</td>
        <td>${lesson.description}</td>
        <td>${lesson.homework}</td>
        <td>
          <button class="edit" data-id="${lesson.id}">Edit</button>
          <button class="delete" data-id="${lesson.id}">Delete</button>
          ${syncIcon}
        </td>
      `;
      tableBody.appendChild(row);
    });
    
    if (!hasResults) {
      tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 20px; color: #666;">No lessons found for this date</td></tr>`;
    }
  } else {
    // Week view mode - show lessons for current week
    const start = getStartOfWeek(currentWeekStart);
    const end = getEndOfWeek(currentWeekStart);
    
    document.getElementById("currentWeekLabel").textContent = 
      `Current Week: ${start.toLocaleDateString("en-US", { month: "long", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`;

    // Filter and sort lessons for the current week
    const startDate = new Date(start.toISOString().split("T")[0] + "T00:00:00");
    const endDate = new Date(end.toISOString().split("T")[0] + "T23:59:59");
    
    // Filter lessons for the current week and deduplicate
    const uniqueLessons = new Map();
    uniqueByContent.filter((lesson) => {
      // Normalize dates (avoid timezone issues)
      const lessonDate = new Date(lesson.date + "T00:00:00");
      return lessonDate >= startDate && lessonDate <= endDate;
    }).forEach(lesson => {
      uniqueLessons.set(lesson.id, lesson);
    });
    
    // Convert back to array and sort
    const filteredLessons = Array.from(uniqueLessons.values());
    
    // Sort lessons by date, then by class for same date
    filteredLessons.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.class.localeCompare(b.class);
    });

    filteredLessons.forEach((lesson) => {
      hasResults = true;
      const row = document.createElement("tr");
      const syncIcon = lesson.syncStatus === 'pending' ? ' ⏳' : '';
      row.innerHTML = `
        <td>${index++}</td>
        <td>${formatDateForDisplay(lesson.date)}</td>
        <td>${lesson.day}</td>
        <td>${lesson.class}</td>
        <td>${lesson.description}</td>
        <td>${lesson.homework}</td>
        <td>
          <button class="edit" data-id="${lesson.id}">Edit</button>
          <button class="delete" data-id="${lesson.id}">Delete</button>
          ${syncIcon}
        </td>
      `;
      tableBody.appendChild(row);
    });
    
    if (!hasResults) {
      tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 20px; color: #666;">No lessons found for this week</td></tr>`;
    }
  }

  // Event Listeners for edit/delete (remove existing listeners first)
  document.querySelectorAll(".edit").forEach(btn => {
    // Clone the button to remove all event listeners
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    newBtn.addEventListener("click", () => editLesson(newBtn.dataset.id));
  });
  document.querySelectorAll(".delete").forEach(btn => {
    // Clone the button to remove all event listeners
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    newBtn.addEventListener("click", () => deleteLesson(newBtn.dataset.id));
  });
}

// ✏️ Edit function
async function editLesson(id) {
  if (!localDB) return;
  
  editId = id;
  const allLessons = await localDB.getAllLessons();
  const selectedLesson = allLessons.find(lesson => lesson.id === id);

  if (selectedLesson) {
    document.getElementById("date").value = selectedLesson.date;
    document.getElementById("day").value = selectedLesson.day;
    document.getElementById("class").value = selectedLesson.class;
    document.getElementById("description").value = selectedLesson.description;
    document.getElementById("homework").value = selectedLesson.homework;
    window.addBtn.textContent = "Update Lesson";
  }
}

// ❌ Delete function
async function deleteLesson(id) {
  if (!appInitialized || !localDB) {
    alert("App not initialized yet. Please wait...");
    return;
  }

  if (confirm("Are you sure you want to delete this lesson?")) {
    try {
      if (syncManager) {
        await syncManager.deleteLesson(id);
      } else {
        await localDB.deleteLesson(id);
      }
      alert("Lesson deleted successfully!");
      loadLessons();
    } catch (error) {
      console.error('Failed to delete lesson:', error);
      alert("Failed to delete lesson. Please try again.");
    }
  }
}

function clearForm() {
  document.getElementById("date").value = "";
  document.getElementById("day").value = "";
  document.getElementById("class").value = "";
  document.getElementById("description").value = "";
  document.getElementById("homework").value = "";
}

localStorage.setItem("currentWeekStart", currentWeekStart.toISOString());

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', initApp);
