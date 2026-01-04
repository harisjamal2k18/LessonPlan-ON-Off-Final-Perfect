// Cache bust: v1.1 - Removed "Current Week:" text
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getFirestore, collection, query, orderBy, onSnapshot, doc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

// Helper function to format date from YYYY-MM-DD to DD-MM-YY
function formatDateForDisplay(dateString) {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-');
  return `${day}-${month}-${year.slice(-2)}`;
}

// Firebase config (same as app.js)
const firebaseConfig = {
  apiKey: "AIzaSyDW-HzUPk1xRxm1_EkMl_Qt0q8Vagux9aQ",
  authDomain: "lessonplan-109d1.firebaseapp.com",
  databaseURL: "https://lessonplan-109d1-default-rtdb.firebaseio.com",
  projectId: "lessonplan-109d1",
  storageBucket: "lessonplan-109d1.firebasestorage.app",
  messagingSenderId: "280326343591",
  appId: "1:280326343591:web:0dcbb50f1a5d65a8900482"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// DOM Elements - will be initialized after DOM is loaded
let tableBody, currentWeekLabel, prevWeekBtn, nextWeekBtn;

// 🧭 Remember last viewed week using localStorage
let savedWeek = localStorage.getItem("viewCurrentWeekStart");
let currentWeekStart = savedWeek ? new Date(savedWeek) : getStartOfWeek(new Date());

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

// 📅 Helper: Get day name from date
function getDayName(dateString) {
  const date = new Date(dateString + 'T00:00:00');
  return date.toLocaleDateString('en-US', { weekday: 'long' });
}

// 📅 Helper: Format date for display
function formatDate(dateString) {
  const date = new Date(dateString + 'T00:00:00');
  return date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric' 
  });
}

// 🗓️ Helper: Generate week days array
function getWeekDays(startDate) {
  const days = [];
  const start = new Date(startDate);
  
  for (let i = 0; i < 7; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    days.push({
      date: day.toISOString().split('T')[0],
      dayName: day.toLocaleDateString('en-US', { weekday: 'long' }),
      displayDate: formatDate(day.toISOString().split('T')[0])
    });
  }
  
  return days;
}

// 📖 Render lessons for current week with day headings
function renderWeekLessons(allLessons) {
  tableBody.innerHTML = '';
  
  const start = getStartOfWeek(currentWeekStart);
  const end = getEndOfWeek(currentWeekStart);
  
  // Update week label
  currentWeekLabel.textContent = 
    `${start.toLocaleDateString("en-US", { month: "long", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`;

  // Update week range (if element exists)
  // if (weekRange) {
  //   weekRange.textContent = `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  // }

  // Filter lessons for current week
  const startDate = new Date(start.toISOString().split("T")[0] + "T00:00:00");
  const endDate = new Date(end.toISOString().split("T")[0] + "T23:59:59");
  
  const weekLessons = allLessons.filter((lesson) => {
    const lessonDate = new Date(lesson.date + "T00:00:00");
    return lessonDate >= startDate && lessonDate <= endDate;
  });

  // Group lessons by date
  const lessonsByDate = {};
  weekLessons.forEach(lesson => {
    if (!lessonsByDate[lesson.date]) {
      lessonsByDate[lesson.date] = [];
    }
    lessonsByDate[lesson.date].push(lesson);
  });

  // Get week days
  const weekDays = getWeekDays(currentWeekStart);
  let totalIndex = 1;

  // Render each day of the week
  weekDays.forEach(dayInfo => {
    const dayLessons = lessonsByDate[dayInfo.date] || [];
    
    // Add day header row
    const dayHeaderRow = document.createElement('tr');
    dayHeaderRow.className = 'day-header';
    dayHeaderRow.innerHTML = `
      <td colspan="7" style="background-color: #e9ecef; font-weight: bold; text-align: center; padding: 12px;">
        ${dayInfo.dayName} - ${dayInfo.displayDate}
        ${dayLessons.length > 0 ? `(${dayLessons.length} lesson${dayLessons.length > 1 ? 's' : ''})` : '(No lessons)'}
      </td>
    `;
    tableBody.appendChild(dayHeaderRow);

    // Add lessons for this day
    if (dayLessons.length > 0) {
      // Sort lessons by class for same date
      dayLessons.sort((a, b) => (a.class || '').localeCompare(b.class || ''));
      
      dayLessons.forEach(lesson => {
        const row = document.createElement('tr');
        const viewed = !!lesson.viewed;
        const btnLabel = viewed ? 'Viewed' : 'Deviewed';
        const btnClass = viewed ? 'btn-viewed' : 'btn-deviewed';
        
        row.innerHTML = `
          <td>${totalIndex++}</td>
          <td>${formatDateForDisplay(lesson.date) || ''}</td>
          <td>${lesson.day || ''}</td>
          <td>${lesson.class || ''}</td>
          <td>${lesson.description || ''}</td>
          <td>${lesson.homework || ''}</td>
          <td>
            <button class="${btnClass}" data-id="${lesson.id}" aria-pressed="${viewed}">${btnLabel}</button>
          </td>
        `;
        tableBody.appendChild(row);
      });
    } else {
      // Add empty row for days with no lessons
      const emptyRow = document.createElement('tr');
      emptyRow.innerHTML = `
        <td colspan="7" style="text-align: center; padding: 15px; color: #6c757d; font-style: italic;">
          No lessons scheduled for ${dayInfo.dayName}
        </td>
      `;
      tableBody.appendChild(emptyRow);
    }
  });

  // Attach toggle handlers for all buttons
  document.querySelectorAll('button.btn-viewed, button.btn-deviewed').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const currentlyViewed = btn.classList.contains('btn-viewed');
      try {
        await updateDoc(doc(db, 'lessons', id), { viewed: !currentlyViewed });
      } catch (e) {
        console.error('Failed to update viewed flag', e);
        alert('Failed to update status. Please retry.');
      }
    });
  });
}

// Initialize DOM elements
function initDOMElements() {
  tableBody = document.getElementById('viewTable');
  currentWeekLabel = document.getElementById('currentWeekLabel');
  // weekRange = document.getElementById('weekRange');
  prevWeekBtn = document.getElementById('prevWeekBtn');
  nextWeekBtn = document.getElementById('nextWeekBtn');
  
  // Debug: Log all found elements
  console.log('DOM Elements found:', {
    tableBody: !!tableBody,
    currentWeekLabel: !!currentWeekLabel,
    // weekRange: !!weekRange,
    prevWeekBtn: !!prevWeekBtn,
    nextWeekBtn: !!nextWeekBtn
  });
  
  // Check for critical elements (weekRange is optional)
  if (!tableBody || !currentWeekLabel || !prevWeekBtn || !nextWeekBtn) {
    console.error('Critical DOM elements not found:', {
      tableBody: !!tableBody,
      currentWeekLabel: !!currentWeekLabel,
      prevWeekBtn: !!prevWeekBtn,
      nextWeekBtn: !!nextWeekBtn
    });
    return false;
  }
  
  return true;
}

// Setup event listeners
function setupEventListeners() {
  // 🧭 Week Navigation Event Listeners
  prevWeekBtn.addEventListener('click', () => {
    currentWeekStart.setDate(currentWeekStart.getDate() - 7);
    localStorage.setItem("viewCurrentWeekStart", currentWeekStart.toISOString());
    // Re-render with current data
    if (window.allLessonsData) {
      renderWeekLessons(window.allLessonsData);
    }
  });

  nextWeekBtn.addEventListener('click', () => {
    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    localStorage.setItem("viewCurrentWeekStart", currentWeekStart.toISOString());
    // Re-render with current data
    if (window.allLessonsData) {
      renderWeekLessons(window.allLessonsData);
    }
  });
}

// Initialize the app when DOM is loaded
function initApp() {
  console.log('Initializing view app...');
  console.log('Document ready state:', document.readyState);
  
  // Add a small delay to ensure DOM is fully ready
  setTimeout(() => {
    console.log('Starting DOM initialization...');
    
    // Initialize DOM elements
    if (!initDOMElements()) {
      console.error('Failed to initialize DOM elements');
      return;
    }
    
    // Setup event listeners
    setupEventListeners();
    
    // Initialize Firebase query
    initFirebaseQuery();
    
    console.log('View app initialized successfully');
  }, 100);
}

// Initialize Firebase query
function initFirebaseQuery() {
  // Live query - get all lessons and render current week
  const lessonsQuery = query(collection(db, 'lessons'), orderBy('date', 'asc'));
  onSnapshot(lessonsQuery, (snapshot) => {
    const lessons = [];
    snapshot.forEach(docSnap => {
      lessons.push({ id: docSnap.id, ...docSnap.data() });
    });
    
    // Store all lessons globally for week navigation
    window.allLessonsData = lessons;
    
    // Ensure stable ordering by date then class
    lessons.sort((a, b) => {
      const dc = (a.date || '').localeCompare(b.date || '');
      if (dc !== 0) return dc;
      return (a.class || '').localeCompare(b.class || '');
    });
    
    // Render current week
    renderWeekLessons(lessons);
  });
}

// Save current week to localStorage
localStorage.setItem("viewCurrentWeekStart", currentWeekStart.toISOString());

// Initialize the app when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  // DOM is already loaded
  console.log('DOM already loaded, initializing immediately');
  initApp();
}