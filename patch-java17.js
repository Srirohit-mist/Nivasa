const fs = require('fs');
const path = require('path');

const files = [
  'android/app/capacitor.build.gradle',
  'android/capacitor-cordova-android-plugins/build.gradle',
  'node_modules/@capacitor/android/capacitor/build.gradle',
  'node_modules/@capacitor/app/android/build.gradle',
  'node_modules/@capacitor/browser/android/build.gradle',
];

files.forEach(f => {
  const full = path.resolve(__dirname, f);
  if (!fs.existsSync(full)) return;
  const original = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
  const patched = original.replace(/JavaVersion\.VERSION_21/g, 'JavaVersion.VERSION_17');
  if (original !== patched) {
    fs.writeFileSync(full, patched, 'utf8');
    console.log('Patched:', f);
  } else {
    console.log('Already OK:', f);
  }
});
console.log('Done — Java 17 enforced for Gradle build.');