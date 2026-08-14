import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import { color, radius, space, type } from '../../theme';
import { parseYouTubeId } from '../../utils/youtube';

interface TrackPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (input: { externalId: string; title: string; artist?: string }) => Promise<void>;
}

export function TrackPickerSheet({
  visible,
  onClose,
  onSubmit,
}: TrackPickerSheetProps): React.JSX.Element {
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    const externalId = parseYouTubeId(link);
    if (!externalId) {
      setError('That is not a YouTube link. Paste a watch or share URL, or the 11-character id.');
      return;
    }
    if (!title.trim()) {
      setError('Give the track a title so everyone can see what is playing.');
      return;
    }

    setError(null);
    setBusy(true);
    try {
      await onSubmit({
        externalId,
        title: title.trim(),
        ...(artist.trim() ? { artist: artist.trim() } : {}),
      });
      setLink('');
      setTitle('');
      setArtist('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the track');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.title}>Play something</Text>
          <Text style={styles.sub}>
            Everyone's player loads this video on their own device. Nothing streams through us.
          </Text>

          {error ? <Banner message={error} /> : null}

          <TextField
            label="YouTube link"
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://youtu.be/…"
          />
          <TextField
            label="Title"
            value={title}
            onChangeText={setTitle}
            placeholder="What is this track called"
          />
          <TextField
            label="Artist (optional)"
            value={artist}
            onChangeText={setArtist}
            placeholder="Who made it"
          />

          <Button label="Play for everyone" onPress={submit} loading={busy} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: color.panel,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: color.line,
    padding: space.lg,
    paddingBottom: space.xxl,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.line,
    marginBottom: space.lg,
  },
  title: { fontFamily: type.display.fontFamily, fontSize: 22, fontWeight: '700', color: color.bone },
  sub: {
    marginTop: space.xs,
    marginBottom: space.lg,
    fontFamily: type.body.fontFamily,
    fontSize: 13,
    lineHeight: 19,
    color: color.boneDim,
  },
});
