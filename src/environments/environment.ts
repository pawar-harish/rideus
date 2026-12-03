// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  useMockData: true, // Uses dummy phone numbers, OTP (123456), and sample rides/bookings for initial testing
  googleMapsApiKey: '', // Set your Google Maps Developer API key here (Maps JS, Places, Directions)
  firebase: {
    apiKey: 'AIzaSyAofZVerDBYx5iHlc9g6NTkG7Hgq8kIKcs',
    authDomain: 'rideus-290d5.firebaseapp.com',
    databaseURL: 'https://rideus-290d5-default-rtdb.firebaseio.com',
    projectId: 'rideus-290d5',
    storageBucket: 'rideus-290d5.firebasestorage.app',
    messagingSenderId: '484011720763',
    appId: '1:484011720763:web:a95942acbba5fcfc9a1c1e',
    measurementId: 'G-F7B45KZE2T',
  },
};
