const { withAndroidManifest } = require('@expo/config-plugins');

const REQUIRED_PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  'android.permission.CAMERA',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
];

module.exports = function withMedlinkAndroidPermissions(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const current = manifest['uses-permission'] || [];
    const existing = new Set(current.map((item) => item.$?.['android:name']));
    for (const permission of REQUIRED_PERMISSIONS) {
      if (!existing.has(permission)) {
        current.push({ $: { 'android:name': permission } });
      }
    }
    manifest['uses-permission'] = current;
    return config;
  });
};
