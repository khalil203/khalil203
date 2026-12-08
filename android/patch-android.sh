#!/usr/bin/env bash
# Adds the permissions JARVIS needs and its icon to the generated Android project.
set -euo pipefail
M=android/app/src/main/AndroidManifest.xml
perm() { grep -q "$1" "$M" || sed -i "s#<application#<uses-permission android:name=\"$1\" />\n    <application#" "$M"; }
for p in android.permission.CAMERA android.permission.RECORD_AUDIO android.permission.MODIFY_AUDIO_SETTINGS \
         android.permission.READ_EXTERNAL_STORAGE android.permission.WRITE_EXTERNAL_STORAGE android.permission.MANAGE_EXTERNAL_STORAGE \
         android.permission.READ_MEDIA_IMAGES android.permission.READ_MEDIA_VIDEO android.permission.READ_MEDIA_AUDIO android.permission.POST_NOTIFICATIONS; do perm "$p"; done
grep -q 'requestLegacyExternalStorage' "$M" || sed -i 's#<application#<application android:requestLegacyExternalStorage="true"#' "$M"
# icon in every density
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  dir="android/app/src/main/res/mipmap-${d%%:*}"; size="${d##*:}"; mkdir -p "$dir"
  for n in ic_launcher ic_launcher_round ic_launcher_foreground; do convert ../desktop/build/icon.png -resize "${size}x${size}" "$dir/$n.png"; done
done
rm -rf android/app/src/main/res/mipmap-anydpi-v26
# let JARVIS speak and listen without a first tap
cat > android/app/src/main/java/com/klinko/jarvis/MainActivity.java <<'JAVA'
package com.klinko.jarvis;

import android.media.AudioManager;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
    setVolumeControlStream(AudioManager.STREAM_MUSIC);   // volume buttons control JARVIS's voice
  }
}
JAVA
cat "$M" | grep -c uses-permission
