# Background location on Android 16

Research for [issue 6](https://github.com/XDGFX/everywhere-i-glow/issues/6), read on 26 December 2026.
Nothing here was tested on a phone. "Inference" marks our reasoning rather than a documented fact.

## Answer

Yes. An app installed from an APK can notice a long stay entirely on the phone, using approximate
location and a check every few hours. It needs "Allow all the time" granted on a settings page.
Approximate location is enough in and around towns, but on Android 16 it can be much coarser than the
documented 3 km² in sparsely populated places, so the app must read each fix's stated accuracy.

## Permissions and what the person sees

| Permission | Why |
| --- | --- |
| `ACCESS_COARSE_LOCATION` | Approximate location |
| `ACCESS_BACKGROUND_LOCATION` | [Required for any location access outside a visible activity or foreground service](https://developer.android.com/develop/sensors-and-location/location/permissions#background) |
| `POST_NOTIFICATIONS` | [Notifications are off by default for a new install on Android 13+](https://developer.android.com/develop/ui/views/notifications/notification-permission) |

1. The app asks for approximate location. The dialog offers
   [while using the app, only this time, or deny](https://developer.android.com/develop/sensors-and-location/location/permissions/runtime).
2. It then asks for background access separately. Asking for both at once means
   [the system ignores the request and grants neither](https://developer.android.com/develop/sensors-and-location/location/permissions/runtime).
3. Android has no dialog button for background access. The person must
   [choose "Allow all the time" on a settings page](https://developer.android.com/develop/sensors-and-location/location/permissions/background),
   and the app should explain why first.
4. After the first background use, Android
   [sends a reminder that the app can always access location](https://developer.android.com/develop/sensors-and-location/location/permissions#reminder-background-location-grant).

Background access [has the same precision as foreground access](https://developer.android.com/develop/sensors-and-location/location/permissions/background),
so approximate stays approximate.

## Is approximate location enough?

Mostly. The guide says approximate fixes are
[accurate to within about 3 square kilometres](https://developer.android.com/develop/sensors-and-location/location/permissions#accuracy),
which is small beside areas 30 km apart. The Android 16 source shows two methods:

- **Fixed grid:** a small random offset, then
  [snapping to a grid](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/services/core/java/com/android/server/location/fudger/LocationFudger.java)
  that is [2 km by default](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/services/core/java/com/android/server/location/injector/SystemSettingsHelper.java).
- **Population density:** the fix snaps to the centre of a map cell
  [holding at least a thousand people](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/location/java/android/location/provider/PopulationDensityProviderBase.java).
  Its flag is [enabled in the AOSP Android 16 configuration](https://android.googlesource.com/platform/build/release/+/refs/heads/android16-release/aconfig/bp2a/android.location.flags/density_based_coarse_locations_flag_values.textproto).

With the density method, cells should be small in towns (inference), but the
[size table](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/services/core/java/com/android/server/location/fudger/LocationFudger.java)
includes steps of about 9, 21, 36 and 72 km. A remote stay could therefore land in the wrong area.
The same code sets the fix's accuracy to at least the cell's width, so the app can detect this.

Consequences (inference):

- Ignore or hold back fixes whose accuracy is worse than about 10 km.
- Near a boundary, even a 2 km error can pick the neighbouring area. Group fixes over the whole stay,
  and let the person change the suggested town.
- Precise location would fix remote stays, but isn't worth requesting for that alone.

Geofences do need precise location, both in
[Google Play services](https://developer.android.com/develop/sensors-and-location/location/geofencing) and in
[Android's own version](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/services/core/java/com/android/server/location/geofence/GeofenceManager.java).

## Which API, and how reliable when idle

| Option | Suits a few-hourly check? |
| --- | --- |
| WorkManager periodic job, one fix each run | **Best fit.** [Survives restarts](https://developer.android.com/develop/background-work/background-tasks/persistent); timing is approximate |
| Passive updates | Useful extra. [Adds no location power use](https://developer.android.com/reference/android/location/LocationRequest#PASSIVE_INTERVAL), but only hears fixes other apps requested |
| `setAndAllowWhileIdle` alarm | Fires in Doze, but Android [reserves it for alarms that must go off while idle](https://developer.android.com/reference/android/app/AlarmManager#setAndAllowWhileIdle(int,%20long,%20android.app.PendingIntent)). Not needed |
| Geofences | Poor fit: precise location, [at most 100](https://developer.android.com/develop/sensors-and-location/location/geofencing), and places must be known in advance |
| Foreground service | Works, but [shows a persistent notification](https://developer.android.com/develop/sensors-and-location/location/permissions#foreground). Excessive here |

What delays or stops a job:

- **Doze:** jobs [wait for maintenance windows, which get further apart](https://developer.android.com/training/monitoring-device-state/doze-standby)
  while the phone is unplugged and still. A still phone hasn't changed area, so late checks cost
  little (inference).
- **Rarely opened app:** the "rare" bucket still allows
  [about 10 minutes of jobs a day; "restricted" allows one run a day](https://developer.android.com/topic/performance/power/power-details).
  Either is enough to notice a stay of several days, but not one of a few hours (inference).
  Android 16 [adds a job limit to the "active" bucket](https://developer.android.com/about/versions/16/behavior-changes-all),
  too generous to matter here.
- **Months without opening the app:** Android
  [hibernates it and resets its permissions](https://developer.android.com/topic/performance/app-hibernation).
  Scheduled jobs don't count as use. The person can exempt the app, by turning off
  ["Pause app activity if unused"](https://support.google.com/android/answer/9431959).
- **Battery Saver:** it may [limit location to foreground apps](https://developer.android.com/reference/android/os/PowerManager#LOCATION_MODE_FOREGROUND_ONLY).
- **Failed fixes:** a one-off request [fails more often in the background](https://developer.android.com/reference/android/location/LocationManager#getCurrentLocation(java.lang.String,%20android.location.LocationRequest,%20android.os.CancellationSignal,%20java.util.concurrent.Executor,%20java.util.function.Consumer%3Candroid.location.Location%3E)).
  Treat a gap as unknown, not as having left.

The background limit of [a few location updates an hour](https://developer.android.com/about/versions/oreo/background-location-limits)
is well above what this needs.

### Battery cost

Expected to be very small, but we found no published figure for this pattern. Google's low-power requests
[rely largely on cell towers, avoiding GPS and Wi-Fi, "with minimal battery drain"](https://developer.android.com/develop/sensors-and-location/location/battery),
and Android [forces low-power quality on approximate-only apps](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/services/core/java/com/android/server/location/provider/LocationProviderManager.java).
Four to eight brief checks a day is far below the use Google's battery guidance warns about (inference).

## Without Google Play services

The app needs no Google library. Android's own `LocationManager` accepts approximate-only apps, and
WorkManager [runs on Android's JobScheduler](https://developer.android.com/topic/performance/power/power-details).
What differs is where fixes come from:

- **Pixel with Play services:** request `NETWORK_PROVIDER` or `FUSED_PROVIDER` through
  `LocationManager`. The app has no Google dependency, but the phone's network location does: Google's
  [Location Accuracy](https://support.google.com/android/answer/3467281) uses Wi-Fi and cell signals and, when on,
  periodically collects signal data. That is a phone setting; the app itself still sends nothing.
- **No Play services:** AOSP [names no default network location provider](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/res/res/values/config.xml),
  so one may be missing. Fall back to `GPS_PROVIDER`, which works from satellites but may fail indoors.
  Request it directly: later Android 16 releases
  [enable a flag](https://android.googlesource.com/platform/build/release/+/refs/heads/android16-qpr2-release/aconfig/bp3a/android.location.flags/limit_fused_gps_flag_values.textproto)
  that stops AOSP's [fused provider](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/packages/FusedLocation/src/com/android/location/fused/FusedLocationProvider.java)
  using GPS for low-power requests.
  `getCurrentLocation` [gives up after 30 seconds](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/services/core/java/com/android/server/location/provider/LocationProviderManager.java),
  so a cold GPS start may need `requestLocationUpdates` with a longer time limit.

Network location ["may require a data connection"](https://developer.android.com/reference/android/location/LocationManager#NETWORK_PROVIDER),
which matters when travelling without roaming.

## Limits on apps from outside the Play Store

- **Background location isn't blocked.** It is a
  ["hard restricted" permission](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/res/AndroidManifest.xml)
  that the installer must allow, but [installers allow all such permissions by default](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/java/android/content/pm/PackageInstaller.java).
- **"Restricted settings" doesn't cover location.** Android 16's
  [list](https://android.googlesource.com/platform/packages/modules/Permission/+/refs/heads/android16-release/service/java/com/android/ecm/EnhancedConfirmationService.java)
  covers things like SMS, accessibility and notification access.
- **Play's background location review** is a [Google Play policy](https://support.google.com/googleplay/android-developer/answer/9799150),
  so it applies only if the app is published there.
- **Developer verification** will affect installing and updating, not location. It
  [reaches all apps on certified devices worldwide in 2027](https://developer.android.com/developer-verification).
  The options are full verification, a [limited account for up to 50 devices without an ID check](https://developer.android.com/developer-verification/guides),
  ADB (unchanged), or a [one-time "advanced flow" with a one-day wait](https://developer.android.com/developer-verification/guides/faq).
- **Advanced Protection**, if turned on, [blocks unknown apps and their updates](https://support.google.com/android/answer/16339980).

## Not confirmed

- Whether the Pixel 10's Android 16 build uses the density method, and what cell sizes it returns.
- Which app supplies network location on a given Pixel, and how well it works offline or abroad.
- Actual battery use, job timing and success rate over several days.
- Whether Pixel's Battery Saver uses the foreground-only mode.
- Whether the Pixel's file or browser installer keeps the default permission allowance described above.

## Recommendation

Build it with Android's own APIs, which work without Google Play services:

1. Keep it off by default. When turned on, explain it, then ask for approximate location, background
   access and notifications, in that order.
2. Run a WorkManager job about every four hours. Request one low-power `LocationManager` fix from the
   network or fused provider, falling back to `GPS_PROVIDER`. Listen passively as well if gaps prove common.
3. Do this in native code, because the page isn't running then. Keep a short local history of time,
   area and accuracy, and delete it once a stay is resolved.
4. Suggest a stay only after several good fixes in one area, and only for stays of a day or more.
5. Check for lost permissions each time the app opens, and say so if prompts have stopped.

Before building the full feature, run a throwaway logger on the phone for a week, including a trip
somewhere remote. That would settle most of the unconfirmed points.
