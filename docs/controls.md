# Global JS controls

A few aspects of Element Call's interface can be controlled through a global API on the `window`.

## Picture-in-picture

- `controls.canEnterPip(): boolean` Determines whether it's possible to enter picture-in-picture mode.
- `controls.enablePip(): void` Puts the call interface into picture-in-picture mode. Throws if not in a call.
- `controls.disablePip(): void` Takes the call interface out of picture-in-picture mode, restoring it to its natural display mode. Throws if not in a call.
- `controls.onPipMediaOrientationUpdate: ((orientation: "landscape"|"portrait") => void) | undefined` Callback called whenever the PiP media orientation changes.
  The client should track this value to already initiate the pip in the right orientation.
  It should update the orientation of the current Pip window when called.

## Audio devices

On mobile platforms (iOS, Android), web views do not reliably support selecting audio output devices such as the main speaker, earpiece, or headset. To address this limitation, the following functions allow the hosting application (e.g., Element Web, Element X) to manage audio devices via exposed JavaScript interfaces. These functions must be enabled using the URL parameter `controlledAudioDevices` to take effect.

- `controls.setAvailableAudioDevices(devices: { id: string, name: string, forEarpiece?: boolean, isEarpiece?: boolean isSpeaker?: boolean, isExternalHeadset?: boolean }[]): void` Sets the list of available audio outputs. `forEarpiece` is used on iOS only.
  It flags the device that should be used if the user selects earpiece mode. This should be the main stereo loudspeaker of the device.
- `controls.setAudioDeviceSnapshot(devices, activeDeviceId: string | null, rejectedDeviceId?: string | null): void` Reports the Android device list and the active route (`null` if unknown). The picker can send explicit user choices, but Element Call won't request a default route in response to a snapshot. A rejected choice is not retried automatically at the playback handover.
- `controls.onAudioDeviceSelect: ((id: string) => void) | undefined` Callback called whenever the user or application selects a new audio output.
- `controls.setAudioDevice(id: string): void` Sets the selected audio device in Element Call's menu. This should be used if the OS decides to automatically switch to Bluetooth, for example.
- `controls.setAudioEnabled(enabled: boolean)` Enables/disables all audio output from the application. Output is enabled by default.
- `controls.onAudioPlaybackStarted: (() => void) | undefined`: Called once when the webview starts setting up audio playback, or immediately on registration if that already happened.
  This signals audio setup, not that a remote participant is already audible.
  In particular android is using it to setup the output channel so that the call volume can
  be controlled by the hardware volume rocker.
- `controls.onRemoteAudioPlaybackStarted: (() => void) | undefined` Fires once when a remote audio element starts playing, including if the host registers after playback started. Local call tones and track attachment do not trigger it. It does not confirm the physical output route or that the audio is audible.
- `controls.onCallFeedback: ((feedback: "connected" | "reconnecting" | "left" | "timeout" | "decline") => void) | undefined`:
  Optional local cues for phone-style calls. Hosts should play them on the
  existing call route without changing that route or publishing the sound.
- `controls.onBackgroundEffectChanged: ((effect: string) => void) | undefined`:
  Reports the selected background effect as `none`, `blur`, `image:<shipped-id>`
  or `added:<local-id>`. Hosts can persist it for the next call without opening
  or changing the current media route.

## Element Call button delegation

Callbacks for buttons in EC that are handled by the native application

- `showNativeAudioDevicePicker: (() => void) | undefined`. Callback called whenever the user presses the output button in the settings menu.
  This button is only shown on iOS. (`/iPad|iPhone|iPod|Mac/.test(navigator.userAgent)`)
- `onBackButtonPressed: (() => void) | undefined`. Callback when the webview detects a tab on the header's back button.
