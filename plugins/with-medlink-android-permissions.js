const { withAndroidManifest } = require('@expo/config-plugins');

const REQUIRED_PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.CAMERA',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
];

module.exports = function withMedlinkAndroidPermissions(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const required = new Set(REQUIRED_PERMISSIONS);

    for (const tag of ['uses-permission', 'uses-permission-sdk-23']) {
      const current = Array.isArray(manifest[tag]) ? manifest[tag] : [];
      const normalized = current.filter((item) => {
        const name = item.$?.['android:name'];
        const directive = item.$?.['tools:node'];
        return !(required.has(name) && (directive === 'remove' || directive === 'removeAll'));
      });

      for (const permission of REQUIRED_PERMISSIONS) {
        const matches = normalized.filter(
          (item) => item.$?.['android:name'] === permission,
        );

        if (matches.length > 0) {
          for (const declaration of matches) {
            if (!declaration.$) continue;
            delete declaration.$['tools:node'];
            delete declaration.$['tools:selector'];
          }

          // Keep exactly one ordinary declaration for each required permission.
          let kept = false;
          for (let index = 0; index < normalized.length; index += 1) {
            if (normalized[index].$?.['android:name'] !== permission) continue;
            if (!kept) {
              kept = true;
            } else {
              normalized.splice(index, 1);
              index -= 1;
            }
          }
        } else if (tag === 'uses-permission') {
          normalized.push({ $: { 'android:name': permission } });
        }
      }

      manifest[tag] = normalized;
    }

    return config;
  });
};
