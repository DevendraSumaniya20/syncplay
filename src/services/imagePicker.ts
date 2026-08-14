import { Alert } from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
  type PhotoQuality,
} from 'react-native-image-picker';
import { ensureCapability } from './permissions';

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
}

/**
 * The server accepts JPEG, PNG and WebP up to 5 MB. Asking the picker to
 * resize means a 12 MP phone photo never becomes a failed upload the person
 * has to interpret — 1024px is more than a 72pt avatar will ever show.
 */
const OPTIONS = {
  mediaType: 'photo',
  maxWidth: 1024,
  maxHeight: 1024,
  // The library types quality as a fixed set of steps rather than any float.
  quality: 0.8 as PhotoQuality,
  includeBase64: false,
} as const;

function toPicked(asset: Asset | undefined): PickedImage | null {
  if (!asset?.uri) return null;
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'avatar.jpg',
    // The server decides what it accepts from this, so a missing type should
    // not silently become something the picker never produced.
    type: asset.type ?? 'image/jpeg',
  };
}

export async function pickFromLibrary(): Promise<PickedImage | null> {
  if (!(await ensureCapability('photoLibrary'))) return null;

  const result = await launchImageLibrary({ ...OPTIONS, selectionLimit: 1 });
  if (result.didCancel) return null;
  if (result.errorCode) {
    Alert.alert('Could not open your photos', result.errorMessage ?? 'Try again.');
    return null;
  }

  return toPicked(result.assets?.[0]);
}

export async function takePhoto(): Promise<PickedImage | null> {
  if (!(await ensureCapability('camera'))) return null;

  const result = await launchCamera({ ...OPTIONS, saveToPhotos: false });
  if (result.didCancel) return null;
  if (result.errorCode) {
    Alert.alert('Could not open the camera', result.errorMessage ?? 'Try again.');
    return null;
  }

  return toPicked(result.assets?.[0]);
}

/**
 * Offers both routes. A sheet with two named options is clearer than one
 * button that guesses which the person meant.
 */
export function chooseImage(onPicked: (image: PickedImage | null) => void): void {
  Alert.alert('Profile picture', 'Where should it come from?', [
    { text: 'Take a photo', onPress: () => void takePhoto().then(onPicked) },
    { text: 'Choose from library', onPress: () => void pickFromLibrary().then(onPicked) },
    { text: 'Cancel', style: 'cancel', onPress: () => onPicked(null) },
  ]);
}
