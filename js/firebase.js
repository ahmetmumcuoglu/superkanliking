// =========================================================
// FIREBASE YAPILANDIRMASI
// Firebase SDK'sı (compat) index.html'de bu modüllerden önce yüklenir.
// =========================================================
export const firebaseConfig = {
  apiKey: "AIzaSyA9heCIgSJdBhD5qqnA-GzNRC03MPXKr7U",
  authDomain: "superkanliking.firebaseapp.com",
  databaseURL: "https://superkanliking-default-rtdb.firebaseio.com",
  projectId: "superkanliking",
  storageBucket: "superkanliking.firebasestorage.app",
  messagingSenderId: "102287723362",
  appId: "1:102287723362:web:58ef35b412096dfb43ba3b",
  measurementId: "G-4684Q87F8Y"
};

firebase.initializeApp(firebaseConfig);
export const db = firebase.database();
