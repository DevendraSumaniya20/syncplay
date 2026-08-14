import { Alert, Linking, Platform } from 'react-native';
import {
  PERMISSIONS,
  RESULTS,
  check,
  openSettings,
  request,
  type Permission,
  type PermissionStatus,
} from 'react-native-permissions';

/**
 * Everything the app knows about permissions, in one file.
 *
 * The platform differences are real and they are all here: iOS has one photo
 * permission, Android has two and which one applies depends on the OS version.
 * Screens ask for a capability — "can I open the camera?" — and never for a
 * platform constant.
 */
export type Capability = 'camera' | 'photoLibrary';

function permissionFor(capability: Capability): Permission | null {
  if (capability === 'camera') {
    return Platform.select({
      ios: PERMISSIONS.IOS.CAMERA,
      android: PERMISSIONS.ANDROID.CAMERA,
      default: null,
    });
  }

  return Platform.select({
    ios: PERMISSIONS.IOS.PHOTO_LIBRARY,
    // Android 13 replaced storage access with a per-media-type permission.
    // Below that, reading a photo still means reading external storage.
    android:
      Number(Platform.Version) >= 33
        ? PERMISSIONS.ANDROID.READ_MEDIA_IMAGES
        : PERMISSIONS.ANDROID.READ_EXTERNAL_STORAGE,
    default: null,
  });
}

export interface PermissionOutcome {
  granted: boolean;
  /** True when the OS will not ask again — the only route left is Settings. */
  blocked: boolean;
  status: PermissionStatus | 'unavailable';
}

function toOutcome(status: PermissionStatus): PermissionOutcome {
  return {
    // LIMITED is iOS's "only some photos": the picker works, so it is a yes.
    granted: status === RESULTS.GRANTED || status === RESULTS.LIMITED,
    blocked: status === RESULTS.BLOCKED,
    status,
  };
}

export async function checkCapability(capability: Capability): Promise<PermissionOutcome> {
  const permission = permissionFor(capability);
  if (!permission) return { granted: false, blocked: false, status: 'unavailable' };

  return toOutcome(await check(permission));
}

/**
 * Asks, but only when asking can do something.
 *
 * Calling `request` on a blocked permission resolves immediately as blocked
 * without showing anything, which looks to the user like a button that does
 * nothing. Checking first is what lets the caller explain instead.
 */
export async function requestCapability(capability: Capability): Promise<PermissionOutcome> {
  const permission = permissionFor(capability);
  if (!permission) return { granted: false, blocked: false, status: 'unavailable' };

  const current = await check(permission);
  if (current === RESULTS.GRANTED || current === RESULTS.LIMITED) return toOutcome(current);
  if (current === RESULTS.BLOCKED) return toOutcome(current);
  if (current === RESULTS.UNAVAILABLE) return toOutcome(current);

  return toOutcome(await request(permission));
}

const COPY: Record<Capability, { title: string; body: string }> = {
  camera: {
    title: 'Camera access is off',
    body: 'SyncPlay needs the camera to take a profile picture. You can turn it on in Settings.',
  },
  photoLibrary: {
    title: 'Photo access is off',
    body: 'SyncPlay needs your photos to choose a profile picture. You can turn it on in Settings.',
  },
};

/**
 * The explanation for a blocked permission. It names what is off and what
 * turns it back on — a dialog that only apologises leaves the person exactly
 * where they were.
 */
export function explainBlocked(capability: Capability): void {
  const { title, body } = COPY[capability];

  Alert.alert(title, body, [
    { text: 'Not now', style: 'cancel' },
    {
      text: 'Open Settings',
      onPress: () => {
        void openSettings().catch(() => Linking.openSettings());
      },
    },
  ]);
}

/**
 * Ask, and explain if the answer is a permanent no. Returns whether the caller
 * may proceed, so a screen can read as one line.
 */
export async function ensureCapability(capability: Capability): Promise<boolean> {
  const outcome = await requestCapability(capability);
  if (outcome.granted) return true;
  if (outcome.blocked) explainBlocked(capability);
  return false;
}
