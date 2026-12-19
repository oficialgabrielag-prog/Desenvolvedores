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
    const current = Array.isArray(manifest['uses-permission'])
      ? manifest['uses-permission']
      : [];
    const required = new Set(REQUIRED_PERMISSIONS);

    // A dependency may leave a tools:node="remove" entry for a permission.
    // Do not treat that removal directive as a valid declaration.
    const normalized = current.filter((item) => {
      const name = item.$?.['android:name'];
      return !(required.has(name) && item.$?.['tools:node'] === 'remove');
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
        // Keep one normal declaration for each required permission.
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
      } else {
        normalized.push({ $: { 'android:name': permission } });
      }
    }

    manifest['uses-permission'] = normalized;
    return config;
  });
};
