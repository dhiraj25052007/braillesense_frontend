/**
 * scripts/patch-voice-deps.js
 * Automatically patches react-native-tts and @react-native-voice/voice Android build files
 * to ensure 100% compatibility with Gradle 9+ and Android Gradle Plugin 8+.
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

// 1. Patch react-native-tts android/build.gradle
const ttsBuildGradle = path.join(
  rootDir,
  'node_modules',
  'react-native-tts',
  'android',
  'build.gradle',
);

if (fs.existsSync(ttsBuildGradle)) {
  const ttsContent = `def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

apply plugin: 'com.android.library'

android {
    namespace "net.no_mad.tts"
    compileSdkVersion safeExtGet('compileSdkVersion', 35)

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 24)
        targetSdkVersion safeExtGet('targetSdkVersion', 35)
        versionCode 1
        versionName "1.0"
    }
}

repositories {
    google()
    mavenCentral()
}

dependencies {
    implementation 'com.facebook.react:react-native:+'
}
`;
  fs.writeFileSync(ttsBuildGradle, ttsContent, 'utf8');
  console.log('[patch-voice-deps] Patched react-native-tts/android/build.gradle');
}

// 2. Patch @react-native-voice/voice android/build.gradle
const voiceBuildGradle = path.join(
  rootDir,
  'node_modules',
  '@react-native-voice',
  'voice',
  'android',
  'build.gradle',
);

if (fs.existsSync(voiceBuildGradle)) {
  const voiceContent = `apply plugin: 'com.android.library'

def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
    namespace "com.wenkesj.voice"
    compileSdkVersion safeExtGet('compileSdkVersion', 35)

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 24)
        targetSdkVersion safeExtGet('targetSdkVersion', 35)
        versionCode 1
        versionName "1.0"
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}

repositories {
    google()
    mavenCentral()
}

dependencies {
    implementation fileTree(dir: 'libs', include: ['*.jar'])
    implementation 'androidx.appcompat:appcompat:1.6.1'
    implementation 'com.facebook.react:react-native:+'
}
`;
  fs.writeFileSync(voiceBuildGradle, voiceContent, 'utf8');
  console.log('[patch-voice-deps] Patched @react-native-voice/voice/android/build.gradle');
}

// 3. Patch @react-native-voice/voice VoiceModule.java for safe options check
const voiceModuleJava = path.join(
  rootDir,
  'node_modules',
  '@react-native-voice',
  'voice',
  'android',
  'src',
  'main',
  'java',
  'com',
  'wenkesj',
  'voice',
  'VoiceModule.java',
);

if (fs.existsSync(voiceModuleJava)) {
  let content = fs.readFileSync(voiceModuleJava, 'utf8');
  if (content.includes('if (!isPermissionGranted() && opts.getBoolean("REQUEST_PERMISSIONS_AUTO")) {')) {
    content = content.replace(
      'if (!isPermissionGranted() && opts.getBoolean("REQUEST_PERMISSIONS_AUTO")) {',
      'if (!isPermissionGranted() && opts != null && opts.hasKey("REQUEST_PERMISSIONS_AUTO") && opts.getBoolean("REQUEST_PERMISSIONS_AUTO")) {',
    );
    fs.writeFileSync(voiceModuleJava, content, 'utf8');
    console.log('[patch-voice-deps] Patched VoiceModule.java for safe permission options check');
  }
}

// 4. Patch VoiceModule.java – rename module from "RCTVoice" to "Voice"
//    The JS dist/index.js does: const Voice = NativeModules.Voice;
//    but the Java getName() returns "RCTVoice" – that mismatch causes the null.
if (fs.existsSync(voiceModuleJava)) {
  let content4 = fs.readFileSync(voiceModuleJava, 'utf8');
  if (content4.includes('return "RCTVoice";')) {
    content4 = content4.replace('return "RCTVoice";', 'return "Voice";');
    fs.writeFileSync(voiceModuleJava, content4, 'utf8');
    console.log('[patch-voice-deps] Patched VoiceModule.java: getName() now returns "Voice"');
  } else {
    console.log('[patch-voice-deps] VoiceModule.java getName() already patched');
  }
}

// 5. Patch @react-native-voice/voice/dist/index.js
//    Ensure getNativeVoice() checks both NativeModules.Voice and NativeModules.RCTVoice,
//    and uses safe execution so "startSpeech of null" can never be thrown.
const voiceDistJs = path.join(
  rootDir,
  'node_modules',
  '@react-native-voice',
  'voice',
  'dist',
  'index.js',
);

if (fs.existsSync(voiceDistJs)) {
  let distContent = fs.readFileSync(voiceDistJs, 'utf8');
  if (distContent.includes('const Voice = react_native_1.NativeModules.Voice;') && !distContent.includes('getNativeVoice')) {
    distContent = distContent.replace(
      `const Voice = react_native_1.NativeModules.Voice;
// NativeEventEmitter is only availabe on React Native platforms, so this conditional is used to avoid import conflicts in the browser/server
const voiceEmitter = react_native_1.Platform.OS !== 'web' ? new react_native_1.NativeEventEmitter(Voice) : null;`,
      `const getNativeVoice = () => react_native_1.NativeModules.Voice || react_native_1.NativeModules.RCTVoice;
let _voiceEmitter = null;
function getVoiceEmitter() {
    if (_voiceEmitter) return _voiceEmitter;
    const v = getNativeVoice();
    if (react_native_1.Platform.OS !== 'web' && v) {
        try {
            _voiceEmitter = new react_native_1.NativeEventEmitter(v);
        } catch (_) {}
    }
    return _voiceEmitter;
}
const Voice = new Proxy({}, {
    get: (target, prop) => {
        const v = getNativeVoice();
        if (!v) {
            if (prop === 'then') return undefined;
            return (...args) => {
                const cb = args.find(a => typeof a === 'function');
                if (cb) cb(new Error('Voice recognition native module is unavailable on this device.'));
            };
        }
        const val = v[prop];
        return typeof val === 'function' ? val.bind(v) : val;
    },
    set: (target, prop, value) => {
        const v = getNativeVoice();
        if (v) v[prop] = value;
        return true;
    }
});
const voiceEmitter = new Proxy({}, {
    get: (target, prop) => {
        const emitter = getVoiceEmitter();
        if (!emitter) return () => ({ remove: () => {} });
        const val = emitter[prop];
        return typeof val === 'function' ? val.bind(emitter) : val;
    }
});`
    );

    // Also wrap start() with check for nativeVoice
    if (distContent.includes('if (react_native_1.Platform.OS === \'android\') {') && !distContent.includes('if (!nativeVoice)')) {
      distContent = distContent.replace(
        'if (react_native_1.Platform.OS === \'android\') {',
        `const nativeVoice = getNativeVoice();
            if (!nativeVoice || typeof nativeVoice.startSpeech !== 'function') {
                reject(new Error('Voice recognition native module is not ready or not supported.'));
                return;
            }
            if (react_native_1.Platform.OS === 'android') {`
      );
    }

    fs.writeFileSync(voiceDistJs, distContent, 'utf8');
    console.log('[patch-voice-deps] Patched @react-native-voice/voice/dist/index.js for robust module lookup');
  } else {
    console.log('[patch-voice-deps] @react-native-voice/voice/dist/index.js already patched or pattern not found');
  }
}
